import asyncio, json
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    pg=await b.new_page(viewport={'width':1800,'height':1200},device_scale_factor=2)
    await pg.goto('file://'+__import__('os').getcwd()+'/screens.html'); await pg.wait_for_timeout(800)
    sizes={}
    for sid in ['s-say','s-tray','s-edit','s-logged']:
      await pg.locator('#'+sid).screenshot(path=f'out/{sid}.png')
    for cid,sel in [('c-pill','#c-pill'),('c-card','#c-card .mcard'),('c-composer','#c-composer'),('c-rings','#c-rings'),('c-rows','#c-rows'),('c-amount','#c-amount'),('c-tray','#c-tray .tray'),('c-drawings','#c-drawings'),('c-bars','#c-bars')]:
      el=pg.locator(sel).first; bb=await el.bounding_box(); sizes[cid]=[round(bb['width']),round(bb['height'])]
      await el.screenshot(path=f'out/{cid}.png',omit_background=True)
    print(json.dumps(sizes))
    await b.close()
asyncio.run(main())
