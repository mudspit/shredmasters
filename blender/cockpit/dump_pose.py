import asyncio,json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':640,'height':360}); await pg.goto('http://localhost:5188'); await pg.wait_for_function("window.game && game.S.mode==='splash'",timeout=120000)
        r=await pg.evaluate("""()=>{const {THREE,RiderAndBike}=game;const v=new RiderAndBike({});for(let i=0;i<300;i++)v.update(1/60,{speed:0,compression:.2,cameraMode:'pov'});
          const rig=v.pov;rig.group.updateMatrixWorld(true);const inv=rig.group.matrixWorld.clone().invert(),bones={};for(const n in rig.b)bones[n]=inv.clone().multiply(rig.b[n].matrixWorld).toArray();return {bones,off:rig.group.position.toArray()}}""")
        json.dump(r,open('/tmp/p/pov.json','w')); print(r['off'])
        for n,m in r['bones'].items(): print(n,[round(x,3) for x in m[12:15]],'Y',[round(x,2) for x in m[4:7]],'Z',[round(x,2) for x in m[8:11]])
        await b.close()
asyncio.run(main())
