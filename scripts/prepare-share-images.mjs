// Reframe the approved game JPEGs and prepare Detetives' transparent logo.
import sharp from "sharp";
import {fileURLToPath} from "node:url";
import {writeFile} from "node:fs/promises";
const root=new URL("../public/",import.meta.url);
const width=1200,height=630,maxBytes=250000;
for (const name of ["uno-universe","uno-pro","dos-pro","no-mercy"]) {
  const input=fileURLToPath(new URL(name+"-share.jpg",root));
  const output=new URL(name+"-share-v2.jpg",root);
  // Center crop and resize without stretching. Keep original logos and card art.
  let bytes;
  for (const quality of [94,92,90,88,86,84,82,80]) {
    bytes=await sharp(input).resize(width,height,{fit:"cover",position:"centre",kernel:"lanczos3"})
      .jpeg({quality,chromaSubsampling:"4:4:4",mozjpeg:true}).toBuffer();
    if(bytes.length<=maxBytes)break;
  }
  if(bytes.length>maxBytes)throw Error("Social preview exceeds byte budget: "+name);
  await writeFile(output,bytes);
  console.log(name+": "+width+"x"+height+", "+bytes.length+" bytes");
}

// The supplied Detetives logo is transparent. Render it on the game's brown
// palette so link cards remain legible on both light and dark messaging apps.
const detectiveLogo=await sharp(fileURLToPath(new URL("logo-detetives.webp",root)))
  .resize({width:1080,height:510,fit:"inside",withoutEnlargement:true}).png().toBuffer();
const bg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><radialGradient id="g"><stop stop-color="#674223"/><stop offset="1" stop-color="#191209"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
let detectiveBytes;
for(const quality of [94,92,90,88,86,84,82,80]){
  detectiveBytes=await sharp(bg).composite([{input:detectiveLogo,gravity:"centre"}]).jpeg({quality,chromaSubsampling:"4:4:4",mozjpeg:true}).toBuffer();
  if(detectiveBytes.length<=maxBytes)break;
}
if(detectiveBytes.length>maxBytes)throw Error("Social preview exceeds byte budget: detetives");
await writeFile(new URL("detetives-share-v2.jpg",root),detectiveBytes);
console.log("detetives: "+width+"x"+height+", "+detectiveBytes.length+" bytes");

const azLogo=await sharp(fileURLToPath(new URL("logo-apocalipse.webp",root)))
  .resize({width:920,height:480,fit:"inside"}).png().toBuffer();
const azImage=await sharp(fileURLToPath(new URL("az-city.webp",root))).resize(width,height)
  .modulate({brightness:.44}).composite([{input:azLogo,gravity:"centre"}])
  .jpeg({quality:82,mozjpeg:true}).toBuffer();
if(azImage.length>maxBytes)throw Error("Social preview exceeds byte budget: apocalipse");
await writeFile(new URL("apocalipse-share-v2.jpg",root),azImage);
