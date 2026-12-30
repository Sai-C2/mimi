"""
Compares each finished recording of a person with its source, above 120 Hz, to see whether the clean-up took any speech.
Lists 10 ms pieces louder than -35 dB below the peak that lost three quarters of their energy: python tools/voice/compare.py > evidence/audio/recordings-compared.txt
"""
import subprocess, json
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfiltfilt
R=str(Path(__file__).resolve().parents[2])+'/'; m=json.load(open(R+'public/audio-manifest.json'))['items']; I=json.load(open(R+'content/source/recordings/index.json'))
rd=lambda f:np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','1','-ar','24000','-'],capture_output=True).stdout,'<f4').astype(float)
s=butter(4,120/12000,'high',output='sos'); out=[]
for w,rs in I.items():
    for r in rs:
        a=sosfiltfilt(s,rd(R+'content/source/recordings/'+r['file'])); b=sosfiltfilt(s,rd(R+'public/'+m[f"word/{w}/{r['by']}"]['file'])); N=2*(len(a)+len(b))
        c=np.fft.irfft(np.fft.rfft(a,N)*np.conj(np.fft.rfft(b,N))); i=c.argmax(); g=c[i]/(b@b); L=i if i<N//2 else i-N
        bb=np.zeros(len(a)); lo=max(0,L); hi=min(len(a),len(b)+L); bb[lo:hi]=b[lo-L:hi-L]*g
        n=240; k=len(a)//n; ea=(a[:k*n].reshape(-1,n)**2).mean(1); eb=(bb[:k*n].reshape(-1,n)**2).mean(1); pk=ea.max()
        lost=((ea>pk*10**-3.5)&(eb<ea*.25)); out.append((int(lost.sum())*10,w,r['by'],[int(x)*10 for x in np.flatnonzero(lost)], round(10*np.log10((ea*lost).max()/pk+1e-9),1)))
out.sort(reverse=True); print(f'{len(out)} recordings, {sum(o[0]>0 for o in out)} lost any such piece, at most {out[0][0]} ms')
for ms,w,by,at,db in out:
    if ms: print(f'word/{w}/{by}: {ms} ms at {at} ms of the source, loudest {db} dB below the peak'.replace('dB below','dB, measured from'))
