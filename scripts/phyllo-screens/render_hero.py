# Renders hero.html frame by frame (30 fps, 2x) and encodes hero.mp4 with ffmpeg.
import asyncio, os, subprocess, shutil
from playwright.async_api import async_playwright
FPS, DUR = 30, 10.0
async def main():
  os.makedirs('frames', exist_ok=True)
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':402,'height':874},device_scale_factor=2)
    await pg.goto('file://'+os.getcwd()+'/hero.html'); await pg.wait_for_timeout(800)
    await pg.add_style_tag(content='body{margin:0}#out{display:block}')
    st=pg.locator('#stage')
    for i in range(int(FPS*DUR)):
      await pg.evaluate(f'frame({i/FPS})')
      await st.screenshot(path=f'frames/{i:04d}.png')
    await b.close()
  subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i','frames/%04d.png','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','hero.mp4'],check=True)
  shutil.rmtree('frames')
asyncio.run(main())
