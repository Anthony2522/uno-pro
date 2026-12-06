// Reframe the existing approved JPEGs only. No new art, no stretching.
import sharp from "sharp";
import {fileURLToPath} from "node:url";
import {writeFile} from "node:fs/promises";
const root=new URL("../public/",import.meta.url);
const width=1200,height=630,maxBytes=250000;
for (const name of ["uno-universe","uno-pro","dos-pro"]) {
  const input=fileURLToPath(new URL(name+"-share.jpg",root));
  const output=new URL(name+"-share-v2.jpg",root);
  // Existing images are 1200×628: center crop the ~4 extra horizontal pixels
  // and resize without stretching. Keep all the original logos and card art.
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
