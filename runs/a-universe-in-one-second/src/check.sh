set -euo pipefail
cd "$(dirname "$0")/.."
python src/flight/playback.py output/Universe-v04.mp4
ffmpeg -nostdin -v error -xerror -i output/Loose-Tick.mp4 -f null -
python - <<'PY'
import json,subprocess
for name,w,h in [('Universe-v04',1920,804),('Loose-Tick',1280,536)]:
    picture,sound=json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',f'output/{name}.mp4']))['streams']
    assert (picture['width'],picture['height'])==(w,h)
    assert picture['r_frame_rate']=='24/1' and int(picture['nb_frames'])==2160
    assert float(picture['duration'])==90
    assert (int(sound['duration_ts']),sound['time_base'],sound['channels'])==(4320000,'1/48000',2)
PY
