import subprocess,re
s=subprocess.check_output(['pandoc','-f','gfm','-t','html5','studio.md']).decode()
parts=re.split(r'<h2[^>]*>(.*?)</h2>',s,flags=re.S)
assert len(parts)==59,len(parts)
nav=''
body=parts[0]
for i in range(1,len(parts),2):
 title=parts[i]
 key='s'+title[:2]
 nav+=f'<a href="#{key}">{title}</a>'
 body+=f'<section id="{key}"><h2>{title}</h2>{parts[i+1]}</section>'
html="""<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LUCID(루시드) · 작가 스튜디오 설계</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#11151d;color:#e5e8ec;font:16px/1.78 system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere}nav{position:fixed;width:285px;height:100vh;overflow:auto;background:#191e28;padding:24px 18px}nav a{display:block;color:#c8d3df;padding:5px;font-size:14px;text-decoration:none}a,nav a:hover,h2{color:#88ebce}main{max-width:1170px;margin-left:285px;padding:36px 5vw}section{border-top:1px solid #34404d;margin-top:40px;padding-top:15px}table{width:100%;border-collapse:collapse;font-size:15px}td,th{padding:12px;border:1px solid #34404d;text-align:left;vertical-align:top}th,pre,input{background:#202938}td:first-child{width:21%;color:#ffceab}pre{overflow:auto;padding:18px}input{width:100%;color:white;border:1px solid #456;padding:12px;margin:15px 0}li{margin-bottom:10px}h1{line-height:1.3}small{color:#8ce3cf}@media(max-width:850px){nav{position:static;width:100%;height:220px}main{margin:0;padding:15px}td,th{padding:6px;font-size:13px}}@media print{nav{display:none}main{margin:0;padding:0}*{color:black!important;background:white!important}tr{break-inside:avoid}pre{white-space:pre-wrap}}
</style><nav><small>LUCID(루시드)　/　STUDIO　0.4</small><input id="q" type="search" placeholder="화면·항목 검색" aria-label="화면·항목 검색"><output></output>"""+nav+'</nav><main>'+body+"""</main><script>
const q=document.querySelector('input');q.oninput=()=>{let n=0;document.querySelectorAll('section').forEach(s=>{let ok=s.textContent.toLowerCase().includes(q.value.trim().toLowerCase());s.hidden=!ok;document.querySelector('a[href="#'+s.id+'"]').style.display=ok?'block':'none';n+=ok});document.querySelector('output').textContent=n+'개 섹션';window.scrollTo(0,0)}
</script></html>"""
assert html.count('<table')>=12
open('studio.html','w').write(html)
print(html.count('<table'),html.count('<section'))
