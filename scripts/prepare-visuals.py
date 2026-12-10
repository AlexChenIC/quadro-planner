"""Build original reduced display geometry from a local collection of QDF files.

Usage: python3 scripts/prepare-visuals.py /path/to/checkout/quadro /path/to/official-qdf

The reference collection used for this release is at Git revision
26db5b6a59611ada7cd4ce1f3e6f931183022924 in https://github.com/mynthquadro/mynthquadro.github.io.
The second input folder contains the additional official model files available at
https://quadroworld.com/files/qdf/{ID}.qdf for A0307–A0310, A0315–A0318,
A0323–A0326 and C0172. The original files stay outside this repository.
QDF placement format: https://github.com/thecodingdad/quadro-3D/blob/main/docs/QDF-FORMAT.md

Retains a rounded line/surface drawing only. The output excludes original source
files, model images, assembly order, connector specifications and material assets.
"""
import argparse
import base64
import hashlib
import json
import math
from pathlib import Path
import re
import zlib

PART = re.compile(r'([\w-]+)\{\s*(\d+),\s*\{([^{}]+)\},\s*([\d.,+\sEe-]+)\}')
MATERIAL = re.compile(r'material3\{(\d+),\s*"([^"]*)",\s*\d+,\s*([\d.+-]+),\s*([\d.+-]+),\s*([\d.+-]+)')
COLORS = {'black':0,'red':1,'green':2,'blue':3,'yellow':4,'white':5,'alu':6,'aluminium':6,'mirror':6}
RGB = [(0.04,0.04,0.04),(1,0,0),(0,0.65,0.15),(0,0.2,1),(1,0.85,0),(1,1,1),(0.5,0.55,0.59),(1,0.46,0),(0.95,0.43,0.57),(0.12,0.6,0.63)]
# Each value is the number of fields AFTER the placement in a live record.
FIELDS = {'tube2':4,'round-tube2':4,'panel2':6,'display2':6,'textil2':6,'lattice2':6,
          'alu2':4,'multi-wheel2':2,'floating-wheel2':2,'casters2':2,'slide2':2,
          'slide-end2':2,'slide-new2':2,'curved-slide2':2,'pool2':2,'pool-small2':2,
          'roof2':2,'roof-large2':2,'textil-round2':3,'connector45_2':3}


def placement(values):
    qw,qx,qy,qz = (math.copysign(math.sqrt(abs(v)),v)/2 for v in values[:4])
    def at(x,y,z):
        # q * (x,y,z) * q^-1, translated to the QDF anchor.
        tx,ty,tz = 2*(qy*z-qz*y), 2*(qz*x-qx*z), 2*(qx*y-qy*x)
        point = (x+qw*tx+qy*tz-qz*ty, y+qw*ty+qz*tx-qx*tz, z+qw*tz+qx*ty-qy*tx)
        return tuple(round((offset + value) / 5) for offset, value in zip(values[4:],point))
    return at


def drawing(source):
    # The archived original files use different legacy text encodings; numeric records are ASCII.
    source = source.read_bytes().decode('latin1')
    header = re.match(r'\s*(\d+),\s*(\d+);',source)
    state = int(header[1]) if header else 0
    palette = {}
    for key,name,r,g,b in MATERIAL.findall(source):
        color = (float(r),float(g),float(b))
        palette[int(key)] = COLORS.get(name.lower(), min(range(len(RGB)),key=lambda i: sum((a-b)**2 for a,b in zip(color,RGB[i]))))
    points, indices, shapes = [], {}, []
    elbows, tube_ends = [], set()
    def shape(kind, color, *coordinates):
        row = [kind,color]
        for p in coordinates:
            if p not in indices:
                indices[p] = len(points)
                points.append(p)
            row.append(indices[p])
        shapes.append(row)
    for kind,mat,transform,rest in PART.findall(source):
        if kind not in FIELDS: continue
        values = [float(v) for v in rest.split(',')]
        # Respect the document's current undo position and birth/deletion intervals.
        size = FIELDS[kind]
        if len(values) not in (size,size+1) or values[size-1] > state or (len(values)>size and values[size] <= state): continue
        coords = [float(v) for v in transform.split(',')]
        if len(coords)!=7: continue
        at = placement(coords)
        c = palette.get(int(mat),3)
        if kind=='connector45_2':
            elbows.append(at(0,0,0))
        elif kind in ('tube2','alu2'):
            length = values[1] + values[2] + (50 if kind=='tube2' else 0)
            if length>0:
                ends=(at(0,0,0),at(length,0,0))
                shape(0 if kind=='tube2' else 5,c,*ends)
                if kind=='tube2': tube_ends.update(ends)
        elif kind=='round-tube2':
            radius=values[1]+values[2]+50
            angles=[i*math.pi/12 for i in range(7)]
            shape(4,c,*(at(math.sin(a)*radius,(1-math.cos(a))*radius,0) for a in angles))
        elif kind in ('panel2','display2','lattice2','textil2'):
            # Inset the panels slightly to show the surrounding tube framework.
            width,height = (values[3]+values[4])/2,(values[1]+values[2])/2
            shape(2 if kind=='lattice2' else 1,c,*(at(x,y,0) for x,y in [(-width,-height),(width,-height),(width,height),(-width,height)]))
        elif kind in ('multi-wheel2','floating-wheel2','casters2'):
            radius = {'multi-wheel2':135,'floating-wheel2':180,'casters2':40}[kind]
            shape(3,c,*(at(0, radius*math.cos(i*math.tau/16), radius*math.sin(i*math.tau/16)) for i in range(16)))
        elif kind in ('slide2','slide-end2','slide-new2','curved-slide2'):
            # Fixed equipment is drawn as a simplified ribbon. Endpoints follow the QDF local axes.
            if kind=='slide2': path=[(0,0,0),(0,-200,350),(0,-640,875),(0,-800,1200)]
            elif kind=='slide-end2': path=[(0,0,0),(0,-80,175),(0,-90,390)]
            elif kind=='slide-new2': path=[(0,0,145),(0,0,0),(0,70,-280),(0,490,-770),(0,850,-1200)]
            else: path=[(600*(1-math.cos(i*math.pi/12)),-800*i/6,600*math.sin(i*math.pi/12)) for i in range(7)]
            edges=[]
            for i,(x,y,z) in enumerate(path):
                left,right=path[max(0,i-1)],path[min(len(path)-1,i+1)]
                dx,dz=right[0]-left[0],right[2]-left[2]; divisor=math.hypot(dx,dz)
                wx,wz=180*dz/divisor,-180*dx/divisor
                edges.append((at(x-wx,y,z-wz),at(x+wx,y,z+wz)))
            for a,b in zip(edges,edges[1:]): shape(1,c,a[0],a[1],b[1],b[0])
        elif kind in ('roof2','roof-large2'):
            x0,x1=(-420,420) if kind=='roof2' else (-400,1200)
            for drop,run in [(-850,0),(0,850)]:
                shape(1,c,at(x0,0,0),at(x1,0,0),at(x1,drop,run),at(x0,drop,run))
        elif kind=='textil-round2':
            for n in range(6):
                a,b=(n*math.pi/12,(n+1)*math.pi/12)
                x0,y0=400*(math.cos(a)-1),400*(1-math.sin(a))
                x1,y1=400*(math.cos(b)-1),400*(1-math.sin(b))
                shape(1,c,at(x0,y0,0),at(x1,y1,0),at(x1,y1,800),at(x0,y0,800))
        elif kind in ('pool2','pool-small2'):
            # The front liner is located in QDF; the frame behind it supplies the rest of the outline.
            width,height,offset=(1200,400,0) if kind=='pool2' else (800,200,200)
            shape(1,c,*(at(x+offset,y,0) for x,y in [(-width/2,0),(width/2,0),(width/2,-height),(-width/2,-height)]))
    # A 45-degree fitting spans the 86.7 mm gap to the adjacent sloping tube.
    # Match the actual tube end in a 5 mm grid; never bridge an arbitrary open socket.
    for elbow in set(elbows):
        matches=[end for end in tube_ends if 16.3 <= math.dist(elbow,end) <= 18.5]
        if matches:
            nearest=min(matches,key=lambda p:abs(math.dist(elbow,p)-17.34))
            shape(0,0,elbow,nearest)
    if not shapes: return None
    encoded=json.dumps([points,shapes],separators=(',',':')).encode()
    return base64.b64encode(zlib.compress(encoded,9)).decode()


def write_groups(geometries, root):
    directory = root / 'assets' / 'drawings'
    directory.mkdir(parents=True, exist_ok=True)
    entries = sorted(geometries.items())
    groups = []
    for start in range(0, len(entries), 24):
        group = dict(entries[start:start + 24])
        payload = json.dumps(group, separators=(',', ':')).encode()
        filename = hashlib.sha256(payload).hexdigest()[:16] + '.json'
        (directory / filename).write_bytes(payload)
        groups.append([filename, ' '.join(group)])
    manifest = '// Generated by scripts/prepare-visuals.py.\nexport const drawingGroups = '
    (root / 'visual-index.js').write_text(manifest + json.dumps(groups, indent=2) + ';\n')
    current = {name for name, _ in groups}
    for previous in directory.glob('*.json'):
        if previous.name not in current and re.fullmatch(r'[0-9a-f]{16}\.json', previous.name):
            previous.unlink()
    print(f'{len(geometries)} drawings in {len(groups)} groups')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folders',type=Path,nargs='+')
    args=parser.parse_args()
    geometries={}
    for folder in args.folders:
        for file in sorted(folder.rglob('*.qdf')):
            data=drawing(file)
            if data: geometries[file.stem.upper()]=data
    if not geometries: raise SystemExit('No QDF models found')
    write_groups(geometries, Path(__file__).resolve().parents[1])

if __name__=='__main__': main()
