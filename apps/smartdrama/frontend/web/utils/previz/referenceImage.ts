import {fileDataUrl} from './export';
/** Shared intake for home and editor; the server performs authoritative image validation. */
export async function preparePrevizReferenceImage(file:File) {
 if(file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPEG or WebP under 5MB');
 let source:Blob=file;
 if(file.type==='image/webp'){
  const bitmap=await createImageBitmap(file);
  try{
   if(bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>16777216)throw new Error('Reference too large, shrink it');
   const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
   const context=canvas.getContext('2d');if(!context)throw new Error('Can\'t read reference image');context.drawImage(bitmap,0,0);
   source=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Image conversion failed')),'image/png'));
  }finally{bitmap.close();}
 }
 if(source.size>5*1024*1024)throw new Error('Converted reference over 5MB, shrink it');
 const data=await fileDataUrl(source);return data.slice(data.indexOf(',')+1);
}
