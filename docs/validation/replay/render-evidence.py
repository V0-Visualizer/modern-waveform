"""Render the selected-window case studies from local inputs; do not share input files."""
import csv, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

work, audio, out = map(Path, sys.argv[1:4])
tracks=json.loads((work/'evidence-replay-private.json').read_text(encoding='utf-8-sig'))
out.mkdir(parents=True,exist_ok=True)
# Match the overview figure's cobalt header, cream paper and navy typography.
ink='#181e46'; soft='#445477'; faint='#c5cae0'; base='#f3f0e6'; panel=base
cobalt='#282fc5'; cream='#ffedb1'; pale='#dfdfff'
amber='#9e4619'; cyan='#185e67'; blue=cobalt; ivory='#a33f13'; mint='#00655c'; violet='#59439b'
fonts=Path('C:/Windows/Fonts')
def font(n,b=False): return ImageFont.truetype(str(fonts/('segoeuib.ttf' if b else 'segoeui.ttf')),n)
def seconds(t): return f'{int(t)//60}:{t%60:06.3f}'

rows=[]
sweeps=[]
energy=np.loadtxt(work/'audit-self-live-energy.csv',delimiter=',',skiprows=1)
energy=energy[(energy[:,4].astype(int)&4)==0]
lines=[s.split('|') for s in (work/'audit-self-live-clock.txt').read_text(encoding='utf-8-sig').splitlines() if s.startswith('CLOCK4|')]
clock=np.unique(np.array([[float(l[2]),float(l[3])] for l in lines]),axis=0)
offset=np.median(clock[:,0]-clock[:,1])
starts=(energy[:,0]-offset)/1000
ends=starts+energy[:,1]/48000
def live(a,b):
    w=np.maximum(0,np.minimum(ends,b)-np.maximum(starts,a))
    assert w.sum() >= .98*(b-a)
    return 10*np.log10(np.average(energy[:,2],weights=w))

for tr in tracks:
    selfaware=tr['name']=='Self Aware'
    file=audio/(('Temper City - Self Aware' if selfaware else 'Farruko - Pepas')+'.flac')
    rate,channels=44100,2
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=sample_rate,channels','-of','json',str(file)]))['streams'][0]
    assert (int(meta['sample_rate']),meta['channels'])==(rate,channels)
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(file),'-f','f32le','-c:a','pcm_f32le','-']),'<f4').reshape(-1,channels)
    acc=np.r_[0,np.cumsum(np.mean(pcm.astype(np.float64)**2,axis=1))]
    def flac(a,b):
        l,r=round(a*rate),round(b*rate)
        assert 0<=l<r<len(acc)
        return 10*np.log10((acc[r]-acc[l])/(r-l))
    i=tr['index']; p=tr['rows'][i-1:i+3]; A,B=p[1:3]
    for j,q in enumerate(p):
        q['flac']=flac(q['a'],q['z'])
        q['live']=live(q['a'],q['z']) if selfaware else None
        rows.append([tr['name'],'AB'[j-1] if j in (1,2) else 'context',q['i'],q['a'],q['z'],q['covered'],q['peak'],q['rms'],q['blend'],q['shaped'],q['height'],q['flac'],q['live']])
    for shift in range(-250,251,25):
        s=shift/1000
        f=flac(B['a']+s,B['z']+s)-flac(A['a']+s,A['z']+s)
        l=live(B['a']+s,B['z']+s)-live(A['a']+s,A['z']+s) if selfaware else None
        sweeps.append([tr['name'],shift,f,l])
    if selfaware:
        assert abs(A['flac']+10.592)<.01 and abs(B['flac']+9.252)<.01
        assert abs(A['live']+22.603)<.01 and abs(B['live']+20.977)<.01
        assert abs(A['blend']-A['shaped'])<1e-8 and abs(B['blend']-B['shaped'])<1e-8
    else:
        assert abs(A['flac']+9.6943)<.01 and abs(B['flac']+14.758)<.01

    im=Image.new('RGB',(1480,936),base); d=ImageDraw.Draw(im)
    def txt(x,y,v,n=22,c=soft,b=False,anchor='lt'):
        d.text((x,y),str(v),font=font(n,b),fill=c,anchor=anchor)
    L,R=372,1410
    X=lambda t:L+(R-L)*(t-tr['lo'])/(tr['hi']-tr['lo'])
    d.rectangle((0,0,1480,184),fill=cobalt)
    txt(56,32,'MODERN WAVEFORM  /  VALIDATION',20,cream,True)
    txt(56,74,tr['name']+': from segment to bar',51,cream,True)
    txt(58,141,'Same timeline, from reported analysis to the height you see.',25,'#e8eaff')
    txt(1410,40,'CASE 01' if selfaware else 'CASE 02',19,cream,True,'rt')
    for tag,q,color in [('A',A,'#eeeeff'),('B',B,pale)]:
        d.rectangle((X(q['a']),216,X(q['z']),747),fill=color)
        txt(X((q['a']+q['z'])/2),194,tag,20,cobalt,True,'mt')
    for q in p+[{'a':p[-1]['z']}]:
        x=X(q['a'])
        for y in range(216,747,10): d.line((x,y,x,y+4),fill=faint,width=2)
    def lane(top,bottom,title,sub,limits,ticks):
        txt(60,top+18,title,24,ink,True)
        txt(60,top+52,sub,17)
        lo,hi=limits
        y=lambda v:bottom-(bottom-top)*(max(lo,min(hi,v))-lo)/(hi-lo)
        for t in ticks:
            d.line((L,y(t),R,y(t)),fill=faint,width=1)
            txt(L-12,y(t)+1,f'{t:g}',16,soft,False,'rm')
        return y
    y=lane(231,348,'01 / Spotify analysis','Points + reconstructed level (dB)',(-52,6),[-40,-20,0])
    assert all(-52<=v<=6 for line in tr['ramps'] for _,v in line)
    assert all(-52<=v<=6 for _,_,v in tr['marks'])
    for line in tr['ramps']:
        d.line([(X(t),y(v)) for t,v in line],fill=violet,width=3)
    for kind,t,v in tr['marks']:
        x,z=X(t),y(v)
        if kind=='peak':
            d.polygon([(x,z-5),(x+5,z),(x,z+5),(x-5,z)],fill=amber)
        else:
            d.ellipse((x-4,z-4,x+4,z+4),outline=cyan,width=2)
    txt(62,316,'Onset',16,cyan,True);txt(126,316,'Peak',16,amber,True);txt(181,316,'Ramp',16,violet,True)
    y=lane(373,472,'02 / Drawing input','Pre-smoothing blend (dB)',(-35,5),[-30,-15,0])
    def step(key,fn,color,dy=0):
        prev=None
        for j,q in enumerate(p):
            v=q[key]
            if v is None: continue
            a,z=X(q['a']),X(q['z']); sy=fn(v)
            d.line((a,sy,z,sy),fill=color,width=4)
            if prev is not None: d.line((a,prev,a,sy),fill=color,width=2)
            if j in (1,2): txt((a+z)/2,sy+dy,f'{v:.2f}',20,color,True,'mt')
            prev=sy
    step('blend',y,violet,-25)
    y=lane(496,612,'03 / Audio reference','Broadband RMS (dBFS)',(-34,0),[-30,-20,-10,0])
    step('flac',y,ivory,-24)
    step('live',y,mint,8)
    txt(62,579,'FLAC',16,ivory,True)
    if selfaware: txt(126,579,'Live Spotify output',16,mint,True)
    y=lane(639,743,'04 / Modern Waveform','Final height (SVG units)',(0,32),[0,16,32])
    for j,q in enumerate(p):
        x=X((q['a']+q['z'])/2); z=y(q['height'])
        d.rounded_rectangle((x-27,z,x+27,y(0)),radius=6,fill=blue)
        if j in (1,2): txt(x,z-24,f"{q['height']:.2f}",20,blue,True,'mt')
    for q in p+[{'a':p[-1]['z']}]: txt(X(q['a']),766,seconds(q['a']),18,soft,False,'mt')
    def delta(key): return B[key]-A[key]
    txt(56,828,f'B - A:  drawing input {delta("blend"):+.2f} dB    /    FLAC {delta("flac"):+.2f} dB    /    final height {delta("height"):+.2f} units',25,ink,True)
    d.rectangle((0,870,1480,936),fill=ink)
    txt(56,894,'Nominal alignment only  /  Segment points are not playback samples  /  Separate vertical scales',21,'#e8eaff')
    im.save(out/('self-aware-source-to-svg.png' if selfaware else 'pepas-source-to-svg.png'),optimize=True)

def write_table(name,header,values):
    with (out/name).open('w',newline='',encoding='utf-8') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(header)
        for r in values:w.writerow([round(x,6) if isinstance(x,float) else x for x in r])
write_table('source-to-svg.csv','track,window,bin_zero_based,start_s,end_s,analysis_coverage_ratio,estimated_envelope_peak_db,estimated_envelope_rms_db,pre_smoothing_blend_db,post_smoothing_db,svg_height_units,flac_rms_dbfs,live_spotify_output_rms_dbfs'.split(','),rows)
write_table('alignment-sweep.csv','track,common_window_shift_ms,flac_delta_db,live_output_delta_db'.split(','),sweeps)
for name in ['Self Aware','Pepas']:
    sample=[r for r in sweeps if r[0]==name]
    for j in [2,3]:
        v=[r[j] for r in sample if r[j] is not None]
        if v: print(name, ['flac','live'][j-2], 'range',round(min(v),3),round(max(v),3), 'negative',sum(x<0 for x in v), 'n',len(v))
for r in rows:
    if r[1] in ('A','B'): print(r)
print('PASS: windows match archived checkpoints; plots and CSVs share the same replay rows')

im=Image.new('RGB',(1480,670),base); d=ImageDraw.Draw(im)
def txt(x,y,v,n=22,c=soft,b=False,anchor='lt'):
    d.text((x,y),str(v),font=font(n,b),fill=c,anchor=anchor)
d.rectangle((0,0,1480,178),fill=cobalt)
txt(56,31,'MODERN WAVEFORM  /  VALIDATION',20,cream,True)
txt(56,71,'When timing changes the answer',50,cream,True)
txt(58,137,'Audio windows move together; Spotify analysis and bar positions stay fixed.',24,'#e8eaff')
for idx,name in enumerate(['Self Aware','Pepas']):
    data=[r for r in sweeps if r[0]==name]
    L,R=(110,705) if idx==0 else (820,1415)
    def x(ms): return L+(ms+250)*(R-L)/500
    def y(db): return 535-(db+8)*18
    d.line((x(0),247,x(0),535),fill=cobalt,width=2)
    txt(L,209,name,28,ink,True)
    for db in [-8,-4,0,4,8]:
        d.line((L,y(db),R,y(db)),fill=soft if db==0 else faint,width=2 if db==0 else 1)
        txt(L-12,y(db),f'{db:+d}' if db else '0',17,soft,False,'rm')
    for ms in [-250,-125,0,125,250]:
        d.line((x(ms),y(-8),x(ms),y(8.9)),fill=cobalt if ms==0 else faint,width=2 if ms==0 else 1)
        txt(x(ms),552,f'{ms:+d}' if ms else '0',17,soft,False,'mt')
    for j,color in [(2,ivory),(3,mint)]:
        p=[(x(r[1]),y(r[j])) for r in data if r[j] is not None]
        if not p: continue
        d.line(p,fill=color,width=4)
        for a,b in p: d.ellipse((a-3,b-3,a+3,b+3),fill=color)
    txt(R,218,'B minus A (dB)',17,soft,False,'rt')
    txt((L+R)/2,575,'Common window shift (ms)',17,soft,False,'mt')
d.rectangle((0,600,1480,670),fill=ink)
txt(59,623,'FLAC RMS',20,'#ffcb9d',True)
txt(218,623,'LIVE SPOTIFY RMS  /  SELF AWARE ONLY',20,'#9fe7d4',True)
txt(1410,623,'Sensitivity test, not a measured delay.',20,'#e8eaff',False,'rt')
im.save(out/'alignment-sweep.png',optimize=True)

# Optional: redraw the prior same-input experiment from the public summary.
if len(sys.argv)>4:
    with Path(sys.argv[4]).open(newline='',encoding='utf-8-sig') as f:
        prior={r['measure']:r for r in csv.DictReader(f) if r['track']=='Wake Me Up'}
    im=Image.new('RGB',(1480,670),base); d=ImageDraw.Draw(im)
    d.rectangle((0,0,1480,178),fill=cobalt)
    txt(56,31,'MODERN WAVEFORM  /  VALIDATION',20,cream,True)
    txt(56,71,'Same input, a smaller dip',50,cream,True)
    txt(58,137,'Wake Me Up  /  two adjacent windows near 1:02',24,'#e8eaff')
    for j,(key,label,detail,col) in enumerate([
        ('preview_4_height','PREVIEW.4','Measured in the live client','#53658b'),
        ('preview_5_height','PREVIEW.5','Offline redraw of the same analysis',blue)]):
        a,b=(float(prior[key][f'bin_{n}']) for n in (1,2))
        x=56+j*714; L=x+65; R=x+628; Y=lambda v:512-v*6
        txt(x,216,label,24,col,True)
        txt(x,252,detail,21)
        for v in (0,16,32):
            d.line((L,Y(v),R,Y(v)),fill=faint,width=1)
            txt(L-13,Y(v),v,17,soft,False,'rm')
        for i,v in enumerate([a,b]):
            xx=L+(i+1)*(R-L)/3
            d.rounded_rectangle((xx-33,Y(v),xx+33,Y(0)),radius=7,fill=col)
            txt(xx,Y(v)-30,f'{v:.2f}',22,col,True,'mt')
            txt(xx,528,'A' if i==0 else 'B',18,soft,True,'mt')
        txt(x,567,f'Dip: {a-b:.2f} SVG units',25,ink,True)
    d.rectangle((0,610,1480,670),fill=ink)
    txt(56,630,'Both charts use 0–32 SVG units. Live output varied by 0.18 dB across three windows.',21,'#e8eaff')
    im.save(out/'wake-me-up-before-after.png',optimize=True)
