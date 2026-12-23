import asyncio,json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':640,'height':360})
        await pg.goto('http://localhost:5188')
        await pg.wait_for_function("window.game && game.S.mode==='splash'",timeout=120000)
        r=await pg.evaluate("""()=>{const {THREE,RiderAndBike}=game;const v=new RiderAndBike({jersey:0xa32422});for(let i=0;i<200;i++)v.update(1/60,{speed:0,compression:.2,crank:0});
          const rig=v.third;rig.group.updateMatrixWorld(true);const inv=rig.group.matrixWorld.clone().invert(),bones={};
          for(const n in rig.b)bones[n]=inv.clone().multiply(rig.b[n].matrixWorld).toArray();
          const out=[];for(const k of ['bike','rider'])rig.meshes[k].children.forEach(m=>{const g=m.geometry,P=[],t=new THREE.Vector3();for(let i=0;i<g.attributes.position.count;i++){t.fromBufferAttribute(g.attributes.position,i);const bi=g.attributes.skinIndex.getX(i);t.applyMatrix4(rig.skeleton.bones[bi].matrixWorld).applyMatrix4(inv);P.push(+t.x.toFixed(5),+t.y.toFixed(5),+t.z.toFixed(5))}
            out.push({kind:k,mat:m.material.name,P,C:Array.from(g.attributes.color.array)})});return {bones,out}}""")
        json.dump(r,open('/tmp/r/rig.json','w'));await b.close()
        for n,m in r['bones'].items(): print(n,[round(x,3) for x in m[12:15]])
asyncio.run(main())
