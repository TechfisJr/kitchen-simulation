import json,socket
from pathlib import Path
root=Path(__file__).resolve().parents[1]
code="import bpy\n"+f"bpy.ops.wm.save_as_mainfile(filepath={str(root/'backups/blender-before-detailed-guests.blend')!r}, copy=True)\n"+f"bpy.ops.wm.open_mainfile(filepath={str(root/'assets/blender/solavita-guests-detailed.blend')!r})"
with socket.create_connection(('127.0.0.1',9876),timeout=30) as s:
 s.sendall(json.dumps({'type':'execute_code','params':{'code':code}}).encode())
 data=b''
 while True:
  chunk=s.recv(65536)
  if not chunk:break
  data+=chunk
  try:
   print(json.dumps(json.loads(data)));break
  except json.JSONDecodeError:pass
