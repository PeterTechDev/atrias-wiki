import sys,os,io,zipfile,json,subprocess,hashlib
from pathlib import Path
from PIL import Image,ImageOps

os.environ['OMP_THREAD_LIMIT']='1'
ocr=Path(os.environ['ATRIAS_CACHE'])/'ocr'
sys.path.insert(0,str(ocr))
import tesserocr
base=Path('content-inbox/revisao/drive')
out=base/'media'
out.mkdir(exist_ok=True)
root=Path(os.environ['ATRIAS_ACERVO'])
api=None
def scan(img):
 global api
 if api is None: api=tesserocr.PyTessBaseAPI(path=str(ocr),lang='por+eng',psm=tesserocr.PSM.SPARSE_TEXT)
 dims=img.size
 img.thumbnail((2200,2200))
 api.SetImage(ImageOps.autocontrast(img.convert('L')))
 api.Recognize()
 words=[]
 for line in api.GetTSVText(0).splitlines():
  a=line.split('\t')
  if len(a)==12 and float(a[10])>=76 and sum(c.isalpha() for c in a[11])>=3:words.append(a[11])
 return [dims,' '.join(words)]
def run(item):
 k,x=item
 p=root/x['path']
 dest=out/(k+'.json')
 if dest.exists():return
 r={'name':p.name,'hash':k,'ext':p.suffix.lower()}
 try:
  assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()==k
  if r['ext'] in ('.json','.dam'):
   a=json.loads(p.read_text('utf-8-sig'))
   r['layout']={s:a.get(s) for s in ['name','width','height','grid','Version']}
   r['fields']=list(a.keys())
  elif r['ext'] in ('.mp3','.wav','.mp4'):
   r['streams']=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height,duration','-of','json',str(p)]))['streams']
   if r['ext']=='.mp4':
    r['ocr']=[scan(Image.open(io.BytesIO(subprocess.check_output(['ffmpeg','-loglevel','error','-ss',str(float(r['streams'][0]['duration'])*f),'-i',str(p),'-frames:v','1','-f','image2pipe','-vcodec','png','-'])))) for f in (.1,.5,.9)]
  elif r['ext']=='.ttf':
   from PIL import ImageFont
   r['font']=ImageFont.truetype(str(p),16).getname()
  elif r['ext']=='.docx':
   with zipfile.ZipFile(p) as doc:r['ocr']=[scan(Image.open(io.BytesIO(doc.read(n)))) for n in doc.namelist() if n.startswith('word/media/') and not n.endswith('/')]
  else:r['ocr']=[scan(Image.open(p))]
 except Exception as e:print(p.name,str(e)[:110],flush=True);return
 r['text']=' '.join(a[1] for a in r.get('ocr',[])).strip()
 dest.write_text(json.dumps(r,ensure_ascii=False),'utf8')
