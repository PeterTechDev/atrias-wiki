"""Line-oriented, local multilingual E5 inference. No remote model code."""
import json
import sys
import os
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

folder = Path(os.environ['ATRIAS_CACHE'])/'e5'
options = ort.SessionOptions()
options.intra_op_num_threads = 4
model = ort.InferenceSession(str(folder/'model_quantized.onnx'), options, providers=['CPUExecutionProvider'])
tokenizer = Tokenizer.from_file(str(folder/'tokenizer.json'))
tokenizer.no_padding()
tokenizer.no_truncation()


def encode(text, kind):
    ids = tokenizer.encode(text, add_special_tokens=False).ids
    prefix = [0] + tokenizer.encode(kind+': ', add_special_tokens=False).ids
    vectors = []
    for i in range(0, len(ids), 384):
        data = np.array([prefix+ids[i:i+384]+[2]], dtype=np.int64)
        hidden = model.run(None, dict(input_ids=data, attention_mask=np.ones_like(data),
                                      token_type_ids=np.zeros_like(data)))[0]
        vectors.append(hidden[0].sum(axis=0))
    vector = np.sum(vectors, axis=0)
    return (vector / np.linalg.norm(vector)).tolist()


for line in sys.stdin:
    request = json.loads(line)
    print(json.dumps(encode(request['text'], request['kind']), allow_nan=False), flush=True)
