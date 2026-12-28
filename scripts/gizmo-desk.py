"""Gizmo's desk. Page axes are (x right, y up, z to camera); here that is (x, -z, y).
Run: blender -b --factory-startup --python build.py -- OUT draft|final [plate,desk,props,env,glb]"""
import bpy, bmesh, math, random, sys, os
import numpy as np
from mathutils import Vector, Euler, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, FINAL = argv[0], argv[1] == 'final'
PARTS = argv[2].split(',') if len(argv) > 2 else ['plate', 'desk', 'props', 'env', 'glb']
os.makedirs(OUT, exist_ok=True)
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'HIP'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.name == 'AMD Radeon RX 9070'
scene.cycles.device = 'GPU'
scene.view_settings.view_transform = 'Raw'
scene.cycles.max_bounces = 8
scene.cycles.sample_clamp_indirect = 4

static = bpy.data.collections.new('static'); scene.collection.children.link(static)
far = bpy.data.collections.new('far'); scene.collection.children.link(far)
loose = bpy.data.collections.new('loose'); scene.collection.children.link(loose)
target = static


# ---------- materials ----------
def rgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1,)


mats = {}
def mat(name, color, rough=0.6, metal=0.0, emit=0.0, noise=0.0, bump=0.0, scale=12, sheen=0.0):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sheen: b.inputs['Sheen Weight'].default_value = sheen
    if emit:
        b.inputs['Emission Color'].default_value = rgb(color); b.inputs['Emission Strength'].default_value = emit
    if noise or bump:
        co = n.new('ShaderNodeTexCoord'); t = n.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 6
        l.new(co.outputs['Object'], t.inputs['Vector'])
        if noise:
            mix = n.new('ShaderNodeHueSaturation'); mix.inputs['Color'].default_value = rgb(color)
            r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0.3; r.inputs['From Max'].default_value = 0.7
            r.inputs['To Min'].default_value = 1 - noise; r.inputs['To Max'].default_value = 1 + noise
            l.new(t.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], mix.inputs['Value']); l.new(mix.outputs['Color'], b.inputs['Base Color'])
        if bump:
            bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
            l.new(t.outputs['Fac'], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    mats[name] = m
    return m


def wood(name, light, dark, stretch=(0.3, 2.6, 2.6), rough=0.5, planks=0.0):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    l.new(co.outputs['Object'], mp.inputs['Vector'])
    vec = mp.outputs['Vector']
    if planks:
        # Each plank samples a different piece of grain.
        sep = n.new('ShaderNodeSeparateXYZ'); l.new(co.outputs['Object'], sep.inputs['Vector'])
        dv = n.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = planks; l.new(sep.outputs['Y'], dv.inputs[0])
        fl = n.new('ShaderNodeMath'); fl.operation = 'FLOOR'; l.new(dv.outputs[0], fl.inputs[0])
        wn = n.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '1D'; l.new(fl.outputs[0], wn.inputs['W'])
        ad = n.new('ShaderNodeVectorMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = (40, 40, 40)
        l.new(wn.outputs['Color'], ad.inputs[0]); l.new(mp.outputs['Vector'], ad.inputs[2]); vec = ad.outputs[0]
    big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 1.3; big.inputs['Detail'].default_value = 5; big.inputs['Distortion'].default_value = 1.1
    fine = n.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 9; fine.inputs['Detail'].default_value = 8
    wave = n.new('ShaderNodeTexWave'); wave.bands_direction = 'Y'; wave.inputs['Scale'].default_value = 0.7; wave.inputs['Distortion'].default_value = 7; wave.inputs['Detail'].default_value = 3
    for t in (big, fine, wave): l.new(vec, t.inputs['Vector'])
    a = n.new('ShaderNodeMix'); a.inputs['Factor'].default_value = 0.16; l.new(big.outputs['Fac'], a.inputs[2]); l.new(wave.outputs['Fac'], a.inputs[3])
    c = n.new('ShaderNodeMix'); c.inputs['Factor'].default_value = 0.3; l.new(a.outputs[0], c.inputs[2]); l.new(fine.outputs['Fac'], c.inputs[3])
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.3; ramp.color_ramp.elements[0].color = rgb(dark)
    ramp.color_ramp.elements[1].position = 0.66; ramp.color_ramp.elements[1].color = rgb(light)
    l.new(c.outputs[0], ramp.inputs['Fac'])
    out = ramp.outputs['Color']
    if planks:
        fr = n.new('ShaderNodeMath'); fr.operation = 'FRACT'; l.new(dv.outputs[0], fr.inputs[0])
        pp = n.new('ShaderNodeMath'); pp.operation = 'PINGPONG'; pp.inputs[1].default_value = 0.5; l.new(fr.outputs[0], pp.inputs[0])
        gap = n.new('ShaderNodeMapRange'); gap.inputs['From Max'].default_value = 0.012; gap.inputs['To Min'].default_value = 0.3; l.new(pp.outputs[0], gap.inputs['Value'])
        tint = n.new('ShaderNodeMapRange'); tint.inputs['To Min'].default_value = 0.84; tint.inputs['To Max'].default_value = 1.12; l.new(wn.outputs['Value'], tint.inputs['Value'])
        mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; l.new(gap.outputs[0], mul.inputs[0]); l.new(tint.outputs[0], mul.inputs[1])
        hs = n.new('ShaderNodeHueSaturation'); l.new(out, hs.inputs['Color']); l.new(mul.outputs[0], hs.inputs['Value']); out = hs.outputs['Color']
    l.new(out, b.inputs['Base Color'])
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.01
    l.new(c.outputs[0], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    mats[name] = m
    return m


GOLD = lambda: mat('gold', 0xd9a441, 0.32, 1.0)
PAPER = lambda: mat('paper', 0xe9dcbd, 0.9, noise=0.12, scale=40)
OAK = lambda: wood('oak', 0xc99a66, 0x8a5a33, planks=1.55)
WALNUT = lambda: wood('walnut', 0x8a5230, 0x3f2212, rough=0.42)


# ---------- geometry ----------
def link(o, m=None):
    target.objects.link(o)
    if m: o.data.materials.append(m)
    return o


def mesh_from(bm, name, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot
    link(o, m)
    if smooth is not None:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
    return o


def box(name, m, lo, hi, bevel=0.015, rot=None, segs=3):
    lo, hi = Vector(lo), Vector(hi); size = hi - lo
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=segs, profile=0.5, affect='EDGES')
    return mesh_from(bm, name, m, (lo + hi) / 2, rot or (0, 0, 0), 40)


def lathe(name, m, profile, loc, segs=48, rot=(0, 0, 0)):
    bm = bmesh.new(); rings = []
    for r, z in profile:
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (2 * math.pi * i / segs for i in range(segs))] if r > 1e-5 else [bm.verts.new((0, 0, z))])
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_from(bm, name, m, loc, rot, 45)


def sphere(name, m, r, loc, segs=24):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=r)
    return mesh_from(bm, name, m, loc, (0, 0, 0), 180)


def torus(name, m, R, r, loc, rot=(0, 0, 0), a=72, b=12):
    bm = bmesh.new(); g = [[bm.verts.new(((R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v))) for v in (2 * math.pi * j / b for j in range(b))] for u in (2 * math.pi * i / a for i in range(a))]
    for i in range(a):
        for j in range(b): bm.faces.new((g[i][j], g[(i + 1) % a][j], g[(i + 1) % a][(j + 1) % b], g[i][(j + 1) % b]))
    return mesh_from(bm, name, m, loc, rot, 180)


def tube(name, m, points, r):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3
    s = cu.splines.new('POLY'); s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q[:3], 1); p.radius = q[3] if len(q) > 3 else 1
    o = bpy.data.objects.new(name, cu); target.objects.link(o); cu.materials.append(m)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o); return link(bpy.data.objects.new(name, me))


def star(name, m, loc, size, points=8, thick=0.012, rot=(math.pi / 2, 0, 0)):
    bm = bmesh.new()
    vs = [bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)) for i in range(points * 2) for a, r in [(math.pi * i / points, size if i % 2 == 0 and i % 4 == 0 else size * 0.62 if i % 2 == 0 else size * 0.24)]]
    f = bm.faces.new(vs); ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_from(bm, name, m, loc, rot)


def group(objs, pivot, rot):
    """Rotate finished pieces together around a pivot."""
    m = Matrix.Translation(pivot) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Translation(-Vector(pivot))
    bpy.context.view_layer.update()
    for o in objs: o.matrix_world = m @ o.matrix_world


def book(x0, x1, z0, h, color, y0=-0.95, y1=1.05, tilt=0.0, ornament=True):
    """Lies flat with the spine to the camera."""
    cloth = mat(f'cloth{color:x}', color, 0.72, noise=0.1, bump=0.35, scale=55, sheen=0.15)
    t = 0.055; o = []
    o.append(box('cover', cloth, (x0, y0 + 0.04, z0), (x1, y1, z0 + t), 0.02))
    o.append(box('cover', cloth, (x0, y0 + 0.04, z0 + h - t), (x1, y1, z0 + h), 0.02))
    o.append(box('spine', cloth, (x0, y0 - 0.03, z0), (x1, y0 + 0.12, z0 + h), 0.07, segs=6))
    o.append(box('pages', PAPER(), (x0 + 0.05, y0 + 0.06, z0 + t), (x1 - 0.05, y1 - 0.05, z0 + h - t), 0.005))
    w = x1 - x0; f = y0 - 0.03
    for u in (0.08, 0.13, 0.87, 0.92):
        o.append(box('band', GOLD(), (x0 + w * u - 0.012, f - 0.006, z0 + 0.075), (x0 + w * u + 0.012, f + 0.02, z0 + h - 0.075), 0.004))
    s = min(h * 0.3, 0.17)
    o.append(star('stamp', GOLD(), (x0 + w / 2, f + 0.006, z0 + h / 2), s))
    for k in (-1, 1):
        o.append(torus('ring', GOLD(), s * 0.42, 0.012, (x0 + w / 2 + k * w * 0.19, f, z0 + h / 2), (math.pi / 2, 0, 0), 32, 8))
        o.append(box('line', GOLD(), (x0 + w / 2 + k * w * 0.105 - w * 0.045, f - 0.005, z0 + h / 2 - 0.007), (x0 + w / 2 + k * w * 0.105 + w * 0.045, f + 0.02, z0 + h / 2 + 0.007), 0.002))
    if ornament:
        top = z0 + h; a, b, c, d = x0 + 0.16, x1 - 0.16, y0 + 0.26, y1 - 0.16
        for lo, hi in (((a, c), (b, c + 0.02)), ((a, d - 0.02), (b, d)), ((a, c), (a + 0.02, d)), ((b - 0.02, c), (b, d))):
            o.append(box('frame', GOLD(), (*lo, top - 0.01), (*hi, top + 0.004), 0))
        o.append(star('rose', GOLD(), ((a + b) / 2, (c + d) / 2, top - 0.008), 0.42, 12, rot=(0, 0, 0)))
        o.append(torus('ring', GOLD(), 0.5, 0.009, ((a + b) / 2, (c + d) / 2, top), a=64, b=6))
    if tilt: group(o, ((x0 + x1) / 2, 0, z0), (0, 0, tilt))
    return o


def standing_book(x, y, w, h, d, color, lean=0.0):
    cloth = mat(f'cloth{color:x}', color, 0.72, noise=0.1, bump=0.35, scale=55, sheen=0.15); o = []
    o.append(box('spine', cloth, (x, y, 0), (x + w, y + d, h), 0.05, segs=5))
    for u in (0.12, 0.17, 0.8, 0.85):
        o.append(box('band', GOLD(), (x + 0.03, y - 0.006, h * u), (x + w - 0.03, y + 0.02, h * u + 0.022), 0.003))
    o.append(star('stamp', GOLD(), (x + w / 2, y + 0.004, h * 0.62), w * 0.3))
    if lean: group(o, (x, y, 0), (0, lean, 0))
    return o


# ---------- the desk and everything he can stand on ----------
desk = box('desk', OAK(), (-24, -7, -0.5), (24, 12.2, 0), 0)

# Must match PLATFORMS in src/lib/gizmoGame.ts.
book(2.1, 4.5, 0, 0.55, 0x1f5a45)
book(5.0, 7.3, 0, 0.52, 0x22365f, tilt=0.03, ornament=False)
book(5.15, 7.25, 0.52, 0.46, 0xc7963a, tilt=-0.04, ornament=False)
book(5.1, 7.2, 0.98, 0.52, 0x9c3a2c)
# Cabinet of small drawers.
cx0, cx1, ch, cy0, cy1 = 8.0, 10.3, 3.1, -0.95, 1.1
box('carcass', WALNUT(), (cx0, cy0 + 0.05, 0.08), (cx1, cy1, ch - 0.1), 0.02)
box('cornice', WALNUT(), (cx0 - 0.07, cy0 - 0.05, ch - 0.13), (cx1 + 0.07, cy1 + 0.05, ch), 0.04)
box('plinth', WALNUT(), (cx0 - 0.05, cy0 - 0.03, 0), (cx1 + 0.05, cy1 + 0.03, 0.14), 0.03)
rows, cols = 4, 2
for r in range(rows):
    for c in range(cols):
        w = (cx1 - cx0 - 0.2) / cols; hh = (ch - 0.36) / rows
        x0 = cx0 + 0.1 + c * w; z0 = 0.2 + r * hh
        box('drawer', wood('drawer', 0xa8693c, 0x5a3219, rough=0.4), (x0 + 0.035, cy0 - 0.02, z0 + 0.03), (x0 + w - 0.035, cy0 + 0.1, z0 + hh - 0.03), 0.03)
        lathe('knob', GOLD(), [(0, 0.13), (0.045, 0.125), (0.06, 0.09), (0.03, 0.05), (0.03, 0.02), (0.07, 0.012), (0.07, 0)], (x0 + w / 2, cy0 - 0.02, z0 + hh / 2 - 0.06), 24, (math.pi / 2, 0, 0))
        box('label', PAPER(), (x0 + w / 2 - 0.19, cy0 - 0.03, z0 + hh / 2 + 0.07), (x0 + w / 2 + 0.19, cy0, z0 + hh / 2 + 0.2), 0.004)

# Brass-bound box on the left.
bx0, bx1, bh = -4.7, -2.6, 0.8
box('chest', WALNUT(), (bx0, -0.85, 0), (bx1, 0.95, bh), 0.03)
box('lid', WALNUT(), (bx0 - 0.03, -0.88, bh - 0.24), (bx1 + 0.03, 0.98, bh), 0.05)
for x in (bx0 + 0.3, bx1 - 0.3):
    box('strap', GOLD(), (x - 0.07, -0.9, 0.0), (x + 0.07, 0.99, bh + 0.004), 0.012)
box('lock', GOLD(), ((bx0 + bx1) / 2 - 0.12, -0.92, bh - 0.4), ((bx0 + bx1) / 2 + 0.12, -0.8, bh - 0.12), 0.03)
star('lockstar', mat('dark', 0x2a1a10, 0.6), ((bx0 + bx1) / 2, -0.915, bh - 0.26), 0.07)

# A plank resting on two stacks behind his path.
box('plank', wood('plank', 0xd9ac72, 0x9c6b3c), (-9.4, -0.75, 2.12), (-5.9, 1.75, 2.25), 0.02)
for x, cs in ((-9.2, (0x5b2a4a, 0x22365f, 0x1f5a45, 0x9c3a2c)), (-7.35, (0xc7963a, 0x1f5a45, 0x5b2a4a, 0x22365f))):
    for i, c in enumerate(cs):
        book(x + 0.04 * (i % 2), x + 1.25 + 0.03 * (i % 3), i * 0.53, 0.53, c, 0.55, 1.75, tilt=0.03 * (-1) ** i, ornament=False)

# ---------- decoration behind the path ----------
def lantern(x, y):
    o = [lathe('base', GOLD(), [(0, 0), (0.42, 0), (0.44, 0.05), (0.36, 0.12), (0.34, 0.16), (0, 0.16)], (x, y, 0)),
         lathe('cap', GOLD(), [(0.4, 1.22), (0.38, 1.28), (0.2, 1.45), (0.1, 1.5), (0.09, 1.6), (0, 1.62)], (x, y, 0)),
         torus('handle', GOLD(), 0.2, 0.02, (x, y, 1.78), (math.pi / 2, 0, 0), 40, 8),
         lathe('candle', mat('wax', 0xf3e3c0, 0.5, emit=0.7), [(0, 0.16), (0.16, 0.16), (0.16, 0.62), (0.13, 0.65), (0, 0.63)], (x, y, 0)),
         lathe('flame', mat('flame', 0xffb04a, emit=26), [(0, 0.68), (0.035, 0.72), (0.045, 0.78), (0.02, 0.88), (0, 0.95)], (x, y, 0), 16)]
    for i in range(6):
        a = math.pi / 6 + i * math.pi / 3
        o.append(tube('bar', GOLD(), [(x + 0.36 * math.cos(a), y + 0.36 * math.sin(a), 0.1), (x + 0.38 * math.cos(a), y + 0.38 * math.sin(a), 1.26)], 0.018))
    li = bpy.data.lights.new('candle', 'POINT'); li.energy = 45; li.color = (1, 0.55, 0.22); li.shadow_soft_size = 0.08
    lo = bpy.data.objects.new('candle', li); lo.location = (x, y - 0.0, 0.85); scene.collection.objects.link(lo)
lantern(-1.75, 2.3)

def armillary(x, y):
    lathe('foot', WALNUT(), [(0, 0), (0.42, 0), (0.44, 0.06), (0.3, 0.13), (0.1, 0.2), (0.06, 0.34), (0.09, 0.4), (0.05, 0.5), (0, 0.5)], (x, y, 0))
    c = (x, y, 1.22)
    for R, rot in ((0.74, (math.pi / 2, 0, 0.25)), (0.68, (math.pi / 2, 0, 1.75)), (0.62, (0.41, 0.2, 0)), (0.56, (1.1, 0.5, 0.3))):
        torus('ring', GOLD(), R, 0.028, c, rot, 96, 10)
    sphere('orb', mat('orb', 0x1d6f74, 0.25, noise=0.25, scale=6), 0.21, c, 32)
    tube('axis', GOLD(), [(x - 0.3, y, 0.5), (x + 0.3, y, 1.94)], 0.014)
armillary(1.15, 2.7)

def mug(x, y):
    glaze = mat('glaze', 0x24406e, 0.22, noise=0.08, scale=8)
    lathe('mug', glaze, [(0, 0.03), (0.36, 0.03), (0.4, 0.08), (0.42, 0.3), (0.42, 0.92), (0.4, 0.95), (0.37, 0.92), (0.37, 0.2), (0, 0.16)], (x, y, 0))
    lathe('clay', mat('clay', 0xc79a6b, 0.8, noise=0.1), [(0.37, 0.0), (0.4, 0.05), (0.425, 0.24), (0.41, 0.26)], (x, y, 0))
    torus('grip', glaze, 0.25, 0.055, (x + 0.47, y, 0.52), (math.pi / 2, 0, 0), 48, 12)
    star('mugstar', GOLD(), (x - 0.05, y - 0.425, 0.6), 0.16, 8, 0.006)
mug(4.9, 2.6)

def scroll(x, y, z, L, r, rot):
    a = lathe('scroll', PAPER(), [(0.02, -L / 2), (r, -L / 2), (r, L / 2), (0.02, L / 2)], (x, y, z), 32, (0, math.pi / 2, rot))
    lathe('ribbon', mat('ribbon', 0x9c2f33, 0.6), [(r + 0.008, -0.06), (r + 0.008, 0.06)], (x, y, z), 32, (0, math.pi / 2, rot))
scroll(-4.9, 2.3, 0.15, 1.9, 0.15, 0.12); scroll(-4.7, 2.62, 0.15, 1.7, 0.15, -0.08); scroll(-4.85, 2.45, 0.41, 1.8, 0.14, 0.03)

for x, w, h, d, c, lean in ((-3.3, 0.42, 1.75, 1.2, 0x9c3a2c, 0), (-2.86, 0.36, 1.95, 1.2, 0x22365f, 0), (6.6, 0.44, 1.9, 1.2, 0x5b2a4a, 0), (7.07, 0.36, 2.15, 1.2, 0x1f5a45, 0)):
    standing_book(x, 3.0, w, h, d, c, lean)
# Ink pot and quill.
lathe('ink', mat('inkglass', 0x16202e, 0.12), [(0, 0), (0.26, 0), (0.28, 0.06), (0.25, 0.26), (0.12, 0.33), (0.12, 0.4), (0.15, 0.42), (0.15, 0.46), (0, 0.46)], (3.0, 2.2, 0))
q = [(3.0 + 0.05 + 0.75 * t ** 1.4, 2.2 + 0.1 * t, 0.35 + 1.5 * t) for t in [i / 14 for i in range(15)]]
tube('rachis', mat('quill', 0xf2ead8, 0.7), q, 0.012)
bm = bmesh.new(); L = []; R_ = []
for i, p in enumerate(q[3:]):
    t = i / 11; w = 0.2 * math.sin(math.pi * min(1, t * 0.93 + 0.07)) ** 0.7
    L.append(bm.verts.new((p[0] - w * 0.75, p[1] - 0.02, p[2] + w * 0.55))); R_.append(bm.verts.new((p[0] + w * 0.75, p[1] + 0.02, p[2] - w * 0.1)))
for i in range(len(L) - 1): bm.faces.new((L[i], R_[i], R_[i + 1], L[i + 1]))
mesh_from(bm, 'vane', mat('vane', 0xe9e2d2, 0.8, noise=0.15, scale=30))

# Gears leaning about.
def gear(x, y, z, R, teeth, rot, m):
    bm = bmesh.new(); vs = []
    for i in range(teeth * 4):
        a = 2 * math.pi * i / (teeth * 4); r = R if i % 4 in (0, 1) else R * 0.84
        vs.append((math.cos(a) * r, math.sin(a) * r))
    inner = [(math.cos(2 * math.pi * i / len(vs)) * R * 0.3, math.sin(2 * math.pi * i / len(vs)) * R * 0.3) for i in range(len(vs))]
    n = len(vs); A = [[bm.verts.new((*p, h)) for p in ring] for h in (0, 0.07) for ring in (vs, inner)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((A[2][i], A[2][j], A[3][j], A[3][i])); bm.faces.new((A[0][j], A[0][i], A[1][i], A[1][j]))
        bm.faces.new((A[0][i], A[0][j], A[2][j], A[2][i])); bm.faces.new((A[1][j], A[1][i], A[3][i], A[3][j]))
    mesh_from(bm, 'gear', m, (x, y, z), rot)
COPPER = mat('copper', 0xb5633a, 0.35, 1.0)
gear(-0.55, 2.1, 0.0, 0.42, 12, (0, 0, 0.2), GOLD()); gear(-0.2, 2.5, 0.075, 0.3, 10, (0, 0, 0.1), COPPER)
gear(9.5, 0.6, ch, 0.34, 12, (0, 0, 0.1), COPPER)

# ---------- out of focus: the window and the far end of the desk ----------
target = far
WHITE = mat('frame', 0xe9e6df, 0.5)
Y = 13.0
for x in range(-20, 21, 5): box('mullion', WHITE, (x - 0.17, Y, 0.9), (x + 0.17, Y + 0.3, 22), 0.03)
for z in (0.9, 9.6): box('rail', WHITE, (-24, Y - 0.05, z - 0.2), (24, Y + 0.35, z + 0.2), 0.03)
box('sill', WHITE, (-24, Y - 1.2, 0.35), (24, Y + 0.4, 0.75), 0.05)
box('wall', mat('wall', 0xb79a7c, 0.9), (-24, Y - 0.2, -8), (24, Y + 0.4, 0.5), 0)
# Outside: snow, sky and bare trees.
bg = mat('sky', 0xffffff); nt = bg.node_tree; nd = nt.nodes; lk = nt.links; nd.clear()
co = nd.new('ShaderNodeTexCoord'); sp = nd.new('ShaderNodeSeparateXYZ'); lk.new(co.outputs['Object'], sp.inputs[0])
mr = nd.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -2; mr.inputs['From Max'].default_value = 20; lk.new(sp.outputs['Z'], mr.inputs['Value'])
ns = nd.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 0.35; ns.inputs['Detail'].default_value = 4; lk.new(co.outputs['Object'], ns.inputs['Vector'])
ad = nd.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 0.35; lk.new(ns.outputs['Fac'], ad.inputs[0]); lk.new(mr.outputs[0], ad.inputs[2])
rp = nd.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements; e[0].position = 0.12; e[0].color = rgb(0xf6efe6); e[1].position = 1.0; e[1].color = rgb(0x5f86b8)
for pos, col in ((0.26, 0xe6ebf2), (0.42, 0xb4c9e2), (0.7, 0x85a8d4)): el = e.new(pos); el.color = rgb(col)
lk.new(ad.outputs[0], rp.inputs[0]); em = nd.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 0.92; lk.new(rp.outputs[0], em.inputs['Color'])
ot = nd.new('ShaderNodeOutputMaterial'); lk.new(em.outputs[0], ot.inputs[0])
box('outside', bg, (-60, 46, -12), (60, 46.2, 42), 0)
bark = mat('bark', 0x4d4a52, 0.95); snow = mat('snow', 0xffffff, 0.8, emit=0.95)
def branch(p, d, L, r, depth, snowy=True):
    pts = [(*p, r)]; q = Vector(p); dd = Vector(d).normalized()
    for _ in range(4):
        dd = (dd + Vector((random.uniform(-0.18, 0.18), random.uniform(-0.08, 0.08), random.uniform(-0.05, 0.14)))).normalized(); q = q + dd * L / 4; pts.append((*q, r * 0.85))
    tube('br', bark, pts, 1.0)
    if snowy and depth < 4: tube('sn', snow, [(a, b, c + r * 0.7, r * 0.8) for a, b, c, r in pts[1:]], 1.0)
    if depth:
        for _ in range(3 if depth > 2 else 2):
            s = Vector((random.uniform(-1, 1), random.uniform(-0.3, 0.3), random.uniform(0.0, 0.9)))
            branch(tuple(q if _ == 0 else Vector(pts[random.randint(2, 4)][:3])), dd * 0.7 + s, L * 0.72, r * 0.6, depth - 1, snowy)
for x, y, s in ((-22, 24, 1), (-13, 30, 1.1), (-6.5, 22, 0.85), (3, 32, 1.2), (10, 23, 0.95), (18, 27, 1.1), (26, 24, 1)):
    branch((x, y, -3), (random.uniform(-0.15, 0.15), 0, 1), 6 * s, 0.34 * s, 4)
for _ in range(90): sphere('flake', snow, random.uniform(0.04, 0.09), (random.uniform(-20, 20), random.uniform(14, 24), random.uniform(1, 16)), 8)
# Garland with lights along the window.
leaf = mat('leaf', 0xb98a3c, 0.45, 0.6); bulb = mat('bulb', 0xffc56b, emit=34)
rope = [(x / 4, Y - 1.0 + 0.1 * math.sin(x), 3.3 + 0.42 * math.cos(x / 4 * 1.25)) for x in range(-92, 93)]
tube('rope', leaf, rope, 0.05)
bm = bmesh.new()
for p in rope:
    for _ in range(5):
        a = random.uniform(0, 6.28); d = Vector((random.uniform(-0.6, 0.6), -abs(math.cos(a)) * 0.6, math.sin(a))).normalized(); s = d.cross(Vector((0, 1, 0.3))).normalized() * 0.09; c = Vector(p); L_ = random.uniform(0.3, 0.55)
        bm.faces.new([bm.verts.new(v) for v in (c, c + d * L_ * 0.5 + s, c + d * L_, c + d * L_ * 0.5 - s)])
mesh_from(bm, 'leaves', leaf)
for i, p in enumerate(rope):
    if i % 4 == 0: sphere('bulb', bulb, 0.07, (p[0], p[1] - 0.3, p[2] + random.uniform(-0.25, 0.25)), 10)
for x, z, s in ((-14, 7.2, 1), (-8.5, 6.4, 0.85), (-3.4, 7.4, 1), (2.2, 6.7, 1.1), (7.6, 7.3, 0.9), (13, 6.5, 1)):
    for k in range(6):
        a = k * math.pi / 3; e_ = (x + math.cos(a) * s * 0.95, Y - 0.6, z + math.sin(a) * s * 0.95)
        tube('fl', GOLD(), [(x, Y - 0.6, z), e_], 0.05)
        for t in (0.45, 0.72):
            for sg in (-1, 1):
                b = a + sg * 0.95; st = (x + math.cos(a) * s * 0.95 * t, z + math.sin(a) * s * 0.95 * t)
                tube('fl', GOLD(), [(st[0], Y - 0.6, st[1]), (st[0] + math.cos(b) * s * 0.3, Y - 0.6, st[1] + math.sin(b) * s * 0.3)], 0.04)
    tube('string', WHITE, [(x, Y - 0.6, z + s), (x, Y - 0.6, 20)], 0.01)
def house(x, y, w, h, color):
    m = mat(f'house{color:x}', color, 0.7); lit = mat('lit', 0xffa93c, emit=2.2); trim = mat('trim', 0xf3ead8, 0.7)
    box('house', m, (x, y, 0), (x + w, y + 1, h), 0.02)
    bm = bmesh.new(); v = [bm.verts.new(c) for c in ((x - .08, y - .06, h), (x + w + .08, y - .06, h), (x + w / 2, y - .06, h + w * .72), (x - .08, y + 1.06, h), (x + w + .08, y + 1.06, h), (x + w / 2, y + 1.06, h + w * .72))]
    for f in ((0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)): bm.faces.new([v[i] for i in f])
    mesh_from(bm, 'roof', m)
    for i in range(2):
        for j in range(int(h / 0.62)):
            a, c = x + w * (0.2 + 0.36 * i), 0.3 + j * 0.6
            box('win', trim, (a - .03, y - .03, c - .03), (a + w * .24 + .03, y, c + .37), 0); box('win', lit, (a, y - .05, c), (a + w * .24, y - .01, c + .34), 0)
    sphere('attic', lit, w * .09, (x + w / 2, y - .06, h + w * .25), 12)
for a in ((-9.6, 8.6, 1.5, 1.7, 0x2b3f66), (-7.9, 9, 1.4, 2.7, 0xb98352), (-6.3, 8.6, 1.4, 1.5, 0xe8ddca), (2.6, 9, 1.5, 2.5, 0x8d3f33), (4.3, 8.7, 1.4, 1.6, 0x35594b), (11.4, 9, 1.5, 2.2, 0xb98352)): house(*a)
# Pleated paper lamp.
shade = mat('shade', 0xffb56b, 0.8, emit=0.75)
def lamp(x, y, r):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=16, radius=r)
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x); k = 1 + 0.045 * (1 if round(a / (2 * math.pi / 48)) % 2 else -1); v.co.x *= k; v.co.y *= k
    mesh_from(bm, 'shade', shade, (x, y, r + 0.75)); lathe('stem', GOLD(), [(0, 0), (0.7, 0), (0.7, 0.08), (0.08, 0.14), (0.08, 0.9)], (x, y, 0))
lamp(8.3, 9, 1.25); lamp(-13, 9, 1.3)
for i, (w, h, c) in enumerate(((.5, 2.2, 0x9c3a2c), (.45, 2.5, 0xc7963a), (.55, 2.1, 0x22365f), (.4, 2.4, 0x1f5a45), (.5, 2.0, 0xe0d2b4))): standing_book(-3.0 + i * .56, 8.8, w, h, 1.2, c)

# ---------- light ----------
target = static
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.2; sun.color = (1, 0.83, 0.62); sun.angle = math.radians(1.1)
so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
SUN = Vector((0.78, -0.42, 0.72)).normalized()  # towards the sun; page: (0.78, 0.72, 0.42)
so.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler()
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = rgb(0xbfd0e8); world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
# A window frame and twigs between the sun and the desk only draw shadows.
hidden = bpy.data.collections.new('gobo'); scene.collection.children.link(hidden); target = hidden
basis = SUN.to_track_quat('Z', 'Y').to_matrix().to_4x4(); far_out = Matrix.Translation(SUN * 22) @ basis
for x in range(-24, 25, 6): box('g', WHITE, (x - 0.24, -14, 0), (x + 0.24, 14, 0.1), 0)
for y in range(-12, 13, 6): box('g', WHITE, (-26, y - 0.2, 0), (26, y + 0.2, 0.1), 0)
random.seed(21)
for i in range(9):
    p = Vector((random.uniform(-20, 20), random.uniform(-9, 4), 0.4)); d = Vector((random.choice((-1, 1)), random.uniform(0.1, 0.8), 0))
    for k in range(3):
        tube('g', bark, [(*(p + d * t * 3.4 + Vector((0, math.sin(t * 5 + k) * 0.25 + k * t * 0.7, 0))), 1.2 - t) for t in (0, .2, .4, .6, .8, 1)], 0.075)
bpy.context.view_layer.update()
for o in hidden.objects:
    o.matrix_world = far_out @ o.matrix_world
    for a in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter'): setattr(o, 'visible_' + a, False)

# ---------- loose props, lit on the page instead of here ----------
target = loose
IVORY = mat('ivory', 0xf1e9d8, 0.32); PIP = mat('pip', 0x1d1a1a, 0.4)
def die(name, s):
    o = [box(name, IVORY, (-s, -s, -s), (s, s, s), s * 0.28, segs=4)]
    P = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (-1, 1), (1, -1), (1, 1)], 5: [(-1, -1), (-1, 1), (1, -1), (1, 1), (0, 0)], 6: [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}
    for face, (n, rot) in {1: ((0, 0, 1), (0, 0, 0)), 6: ((0, 0, -1), (math.pi, 0, 0)), 2: ((0, -1, 0), (math.pi / 2, 0, 0)), 5: ((0, 1, 0), (-math.pi / 2, 0, 0)), 3: ((1, 0, 0), (0, math.pi / 2, 0)), 4: ((-1, 0, 0), (0, -math.pi / 2, 0))}.items():
        for u, v in P[face]:
            c = Euler(rot).to_matrix() @ Vector((u * s * 0.48, v * s * 0.48, s + 0.001)); o.append(lathe('pip', PIP, [(0, 0), (s * 0.16, 0)], c, 14, rot))
    return o
def joined(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.name = name; return o
joined('die', die('die', 0.17))
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.25); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.012, segments=2, affect='EDGES')
mesh_from(bm, 'd20', mat('d20', 0x6d2436, 0.18))
def pencil(L, r):
    body = lathe('pencil', mat('pencil', 0xe0a32c, 0.38), [(r, -L / 2 + 0.2), (r, L / 2 - 0.26)], (0, 0, 0), 6)
    return joined('pencil', [body, lathe('tip', mat('cedar', 0xd9b283, 0.8), [(r * 0.96, L / 2 - 0.26), (r * 0.22, L / 2 - 0.05)], (0, 0, 0), 18), lathe('lead', PIP, [(r * 0.22, L / 2 - 0.05), (0, L / 2)], (0, 0, 0), 12),
        lathe('ferrule', mat('ferrule', 0xc9c4ba, 0.3, 1), [(r * 1.02, -L / 2 + 0.2), (r * 1.08, -L / 2 + 0.17), (r * 1.02, -L / 2 + 0.14), (r * 1.06, -L / 2 + 0.1)], (0, 0, 0), 24), lathe('rubber', mat('rubber', 0xc96a72, 0.8), [(r, -L / 2 + 0.1), (r, -L / 2 + 0.03), (r * 0.8, -L / 2), (0, -L / 2)], (0, 0, 0), 24)])
pencil(2.3, 0.075)
target = static

# ---------- output ----------
def save_radiance(px, w, h, path, k=2.0, q=90, alpha=False):
    """Scene light divided by k, then sRGB-encoded: the page multiplies it back before tone mapping."""
    a = px.reshape(h, w, 4).copy(); c = np.clip(a[..., :3] / k, 0, 1)
    a[..., :3] = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055); a[..., 3] = 1
    im = bpy.data.images.new('out', w, h, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.astype(np.float32).ravel())
    im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)


def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a


def camera(loc, lens=35):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); o.location = loc; o.rotation_euler = (math.pi / 2, 0, 0); c.lens = lens; c.clip_end = 200
    scene.collection.objects.link(o); scene.camera = o; return o


def render(path, w, h, samples):
    r = scene.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.filepath = path + '.exr'
    scene.cycles.samples = samples; scene.cycles.use_denoising = True; scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    bpy.ops.render.render(write_still=True); return bpy.data.images.load(path + '.exr')


loose.hide_render = True
if 'plate' in PARTS:
    # Projected on a plane 7 behind his path, seen from 10 in front of it, focused on him.
    W, H, cy, dist = 32.0, 13.0, 4.2, 17.0; cam = camera((0, -10, 3.0), 36 * dist / W)
    cam.data.shift_y = (cy - 3.0) / W; d = cam.data.dof; d.use_dof = True; d.focus_distance = 10; d.aperture_fstop = (36 * dist / W / 1000) / 0.3
    static.hide_render = False
    hide = [o for o in static.objects if o.name != desk.name]
    for o in hide: o.hide_render = True
    w = 3072 if FINAL else 1536; h = round(w * H / W)
    im = render(f'{OUT}/plate', w, h, 700 if FINAL else 96); save_radiance(pixels(im), w, h, f'{OUT}/plate.png')
    for o in hide: o.hide_render = False
if 'env' in PARTS:
    cam = camera((0, -0.6, 1.3)); cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'
    im = render(f'{OUT}/env', 512, 256, 256)
    hdr = bpy.data.images.new('hdr', 512, 256, float_buffer=True); hdr.pixels.foreach_set(pixels(im)); hdr.file_format = 'HDR'; hdr.filepath_raw = f'{OUT}/desk.hdr'; hdr.save()


def bake(obj, w, h, samples, path):
    im = bpy.data.images.new(path, w, h, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in obj.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    scene.cycles.samples = samples; scene.cycles.use_denoising = False
    b = scene.render.bake; b.view_from = 'ACTIVE_CAMERA'; b.margin = 12
    bpy.ops.object.bake(type='COMBINED'); save_radiance(pixels(im), w, h, f'{OUT}/{path}.png')
    for m in obj.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes.active)


camera((0, -10, 3.0))
if {'desk', 'props', 'glb'} & set(PARTS):
    # Only the visible side of the desk top is kept, with one straight-down texture.
    bm = bmesh.new(); vs = [bm.verts.new((x, y, 0)) for x, y in ((-15, -5), (15, -5), (15, 6.5), (-15, 6.5))]; f = bm.faces.new(vs); uv = bm.loops.layers.uv.new('UVMap')
    for lp, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[uv].uv = c
    top = mesh_from(bm, 'desk_top', OAK()); desk.hide_render = True
    if 'desk' in PARTS: bake(top, 4096 if FINAL else 2048, 1570 if FINAL else 785, 900 if FINAL else 96, 'desk')
    objs = [o for o in static.objects if o not in (desk, top)]
    # Object-space textures must not shift when the pieces are joined.
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True); o.data = o.data.copy() if o.data.users > 1 else o.data
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join()
    props = bpy.context.view_layer.objects.active; props.name = 'props'
    bm = bmesh.new(); bm.from_mesh(props.data); bm.normal_update()
    # The camera never sees backs or undersides.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > 0.35 or (f.normal.z < -0.5 and f.calc_center_median().z < 0.3)], context='FACES'); bm.to_mesh(props.data); bm.free()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('PROPS', len(props.data.polygons), 'faces')
    if 'props' in PARTS: bake(props, 4096 if FINAL else 2048, 4096 if FINAL else 2048, 700 if FINAL else 96, 'props')
    if 'glb' in PARTS:
        plain = bpy.data.materials.new('baked')
        for o in (props, top): o.data.materials.clear(); o.data.materials.append(plain)
        for p in props.data.polygons: p.material_index = 0
        bpy.ops.object.select_all(action='DESELECT')
        for o in [props, top, *loose.objects]: o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/desk.glb', use_selection=True, export_yup=True, export_apply=True)
print('DONE')
