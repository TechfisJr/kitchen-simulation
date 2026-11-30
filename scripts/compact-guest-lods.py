"""Far LOD uses near material in GuestCharacters; strip duplicate image buffers.
Also verifies that swapping geometry preserves skeleton joint indices/bind poses.
"""
import json,struct
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def read(path):
    b=path.read_bytes();n=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+n]);return j,b[28+n:]
checks=[]
for path in (root/'public/assets/characters/guests').glob('*-far.glb'):
    j,data=read(path);near,_=read(path.with_name(path.name.replace('-far','-near')))
    names=lambda doc:[doc['nodes'][i]['name'] for i in doc['skins'][0]['joints']]
    assert names(j)==names(near),'Joint order differs: '+path.name
    def bind(doc,raw):
        a=doc['accessors'][doc['skins'][0]['inverseBindMatrices']];v=doc['bufferViews'][a['bufferView']];start=v.get('byteOffset',0)+a.get('byteOffset',0);return raw[start:start+a['count']*64]
    _,near_data=read(path.with_name(path.name.replace('-far','-near')))
    assert bind(j,data)==bind(near,near_data),'Bind matrices differ: '+path.name
    image_views={image['bufferView'] for image in j.get('images',[]) if 'bufferView' in image}
    mapping={};views=[];chunks=bytearray()
    for i,v in enumerate(j['bufferViews']):
        if i in image_views:continue
        while len(chunks)%4:chunks.append(0)
        old=v.get('byteOffset',0);offset=len(chunks);chunks.extend(data[old:old+v['byteLength']]);v={**v,'byteOffset':offset};mapping[i]=len(views);views.append(v)
    def remap(obj):
        if isinstance(obj,dict):
            for key,value in obj.items():
                if key=='bufferView':obj[key]=mapping[value]
                else:remap(value)
        elif isinstance(obj,list):
            for value in obj:remap(value)
    for key in ['images','textures','samplers']:j.pop(key,None)
    j['materials']=[{'name':'Runtime: uses matching near-LOD material','pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.7}}]
    for mesh in j['meshes']:
        for p in mesh['primitives']:p['material']=0
    remap(j);j['bufferViews']=views;j['buffers'][0]['byteLength']=len(chunks)
    while len(chunks)%4:chunks.append(0)
    text=json.dumps(j,separators=(',',':')).encode();text+=b' '*((-len(text))%4)
    blob=struct.pack('<III',0x46546c67,2,28+len(text)+len(chunks))+struct.pack('<II',len(text),0x4e4f534a)+text+struct.pack('<II',len(chunks),0x004e4942)+chunks
    path.write_bytes(blob);checks.append({'file':path.name,'jointOrderAndBindMatricesMatch':True,'bytes':len(blob)})
(root/'reports/guest-lod-checks.json').write_text(json.dumps(checks,indent=2),encoding='utf-8');print(json.dumps(checks))
