//! Fixed-width hashed posting lists and small-block LZ codec.
//! Pointers refer to non-overlapping slices allocated by the JS bridge.
#![no_std]
use core::{slice,cmp::min};
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

fn bucket(t:&[u8])->usize {
    let x=((t[0] as u32)<<16)|((t[1] as u32)<<8)|t[2] as u32;
    (x.wrapping_mul(2654435761)>>22) as usize
}
#[no_mangle]
pub unsafe extern "C" fn index_add(bits:*mut u32,words:usize,id:usize,p:*const u8,n:usize) {
    if id/32>=words {return}
    for t in slice::from_raw_parts(p,n).windows(3){
        *bits.add(bucket(t)*words+id/32)|=1<<(id%32);
    }
}
// A hash collision admits an extra candidate. JS verifies the whole string.
#[no_mangle]
pub unsafe extern "C" fn lookup(bits:*const u32,words:usize,out:*mut u32,p:*const u8,n:usize){
    let dest=slice::from_raw_parts_mut(out,words);
    dest.fill(!0);
    for t in slice::from_raw_parts(p,n).windows(3).take(48){
        let posting=slice::from_raw_parts(bits.add(bucket(t)*words),words);
        for i in 0..words {dest[i]&=posting[i];}
    }
}
// Substring distance <= 1, measured in Unicode scalar values.
#[no_mangle]
pub unsafe extern "C" fn near(p:*const u8,n:usize,q:*const u8,m:usize)->u32{
    let Ok(text)=core::str::from_utf8(slice::from_raw_parts(p,n)) else{return 0};
    let Ok(needle)=core::str::from_utf8(slice::from_raw_parts(q,m)) else{return 0};
    let mut row=[0u16;65];let mut chars=[' ';64];
    let len=needle.chars().count();
    if !(3..=64).contains(&len){return 0}
    for (j,c) in needle.chars().enumerate(){chars[j]=c;row[j+1]=(j+1) as u16;}
    for c in text.chars(){
        let mut prev=0;
        for j in 1..=len{
            let old=row[j];
            row[j]=min(prev+(c!=chars[j-1]) as u16,min(old,row[j-1])+1);
            prev=old;
        }
        if row[len]<=1{return 1}
    }
    0
}
// Literals: length minus one followed by bytes. Matches: high bit,
// length minus three, then a little-endian 16-bit backward offset.
#[no_mangle]
pub unsafe extern "C" fn encode(p:*const u8,n:usize,out:*mut u8,scratch:*mut u32)->usize{
    let src=slice::from_raw_parts(p,n);
    let dst=slice::from_raw_parts_mut(out,n*2+8);
    let dict=slice::from_raw_parts_mut(scratch,65536);
    dict.fill(0);
    let (mut i,mut k,mut literals)=(0,0,0);
    while i<n{
        let mut len=0;let mut dist=0;
        if i+3<=n{
            let slot=((src[i] as usize*251+src[i+1] as usize)*251+src[i+2] as usize)&65535;
            let last=dict[slot] as usize;
            dict[slot]=(i+1) as u32;
            if last>0 && i+1-last<=65535{
                dist=i+1-last;
                while len<130 && i+len<n && src[i+len-dist]==src[i+len]{len+=1;}
            }
        }
        if len>=4{
            dst[k]=128+(len-3) as u8;dst[k+1]=dist as u8;dst[k+2]=(dist>>8) as u8;
            k+=3;i+=len;literals=0;
        }else{
            if literals==0{k+=1;}
            dst[k]=src[i];k+=1;i+=1;literals+=1;
            dst[k-literals-1]=(literals-1) as u8;
            if literals==128{literals=0;}
        }
    }
    k
}
#[no_mangle]
pub unsafe extern "C" fn decode(p:*const u8,n:usize,out:*mut u8,size:usize)->u32{
    let src=slice::from_raw_parts(p,n);
    let dst=slice::from_raw_parts_mut(out,size);
    let (mut i,mut k)=(0,0);
    while i<n{
        let tag=src[i] as usize;i+=1;
        if tag<128{
            let len=tag+1;
            if i+len>n||k+len>size{return 0}
            dst[k..k+len].copy_from_slice(&src[i..i+len]);i+=len;k+=len;
        }else{
            let len=tag-128+3;
            if i+2>n||k+len>size{return 0}
            let d=src[i] as usize+256*src[i+1] as usize;i+=2;
            if d==0||d>k{return 0}
            for _ in 0..len{dst[k]=dst[k-d];k+=1;}
        }
    }
    (k==size) as u32
}
