set -euo pipefail
mkdir -p qc renders flight/{inspect,test,stage,rgb,ions}
blender -b -t 3 --python-exit-code 1 -P save.py
blender -b Astra.blend -t 3 --python-exit-code 1 -P master/layout.py
blender -b Astra-layout.blend -t 3 --python-exit-code 1 -P master/sweep_check.py -P clockwork/export.py
