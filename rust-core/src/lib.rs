//! Small bounded-memory, dependency-free WASM kernel for gutter detection.
use std::cell::RefCell;
const CAP: usize = 512 * 1024;
thread_local! { static BUFFER: RefCell<Box<[u8]>> = RefCell::new(vec![0; CAP].into_boxed_slice()); }
#[no_mangle] pub extern "C" fn buffer_capacity() -> usize { CAP }
#[no_mangle] pub extern "C" fn buffer_ptr() -> *mut u8 { BUFFER.with(|b| b.borrow_mut().as_mut_ptr()) }
fn find_row(data: &[u8], w: usize, h: usize, t: usize) -> Option<usize> {
    if w < 22 || h == 0 || t >= h || w.checked_mul(h)?.checked_mul(4)? != data.len() { return None; }
    let mut best=t; let mut lowest=f64::INFINITY;
    for y in 0..h { let mut sum=0u64; for x in 10..w-10 { let i=(y*w+x)*4; for c in 0..3 { sum+=data[i+c].abs_diff(data[i+c-4]) as u64; }}
        let score=sum as f64+y.abs_diff(t) as f64*0.15; if score<lowest {lowest=score;best=y;}}
    Some(best)
}
#[no_mangle] pub extern "C" fn best_row(w:usize,h:usize,t:usize)->i32 {
    let n=match w.checked_mul(h).and_then(|v|v.checked_mul(4)){Some(n) if n<=CAP=>n,_=>return -1};
    BUFFER.with(|b|find_row(&b.borrow()[..n],w,h,t).map(|v|v as i32).unwrap_or(-1))
}
#[cfg(test)] mod tests {use super::*;#[test]fn rejects_bad_dimensions(){assert_eq!(find_row(&[],usize::MAX,3,0),None);assert_eq!(best_row(0,0,0),-1);}#[test]fn flat_row(){let data=vec![0;96*3*4];assert_eq!(find_row(&data,96,3,1),Some(1));}}

/// Intersection over smaller rectangle area, for overlapping text detections.
#[no_mangle] pub extern "C" fn overlap_min(ay1:f64,ax1:f64,ay2:f64,ax2:f64,by1:f64,bx1:f64,by2:f64,bx2:f64)->f64 {
    if ![ay1,ax1,ay2,ax2,by1,bx1,by2,bx2].iter().all(|v|v.is_finite()&&*v>=0.0&&*v<=1000.0) { return 0.0; }
    if ay2<=ay1||ax2<=ax1||by2<=by1||bx2<=bx1 { return 0.0; }
    let inter=(ay2.min(by2)-ay1.max(by1)).max(0.0)*(ax2.min(bx2)-ax1.max(bx1)).max(0.0);
    let area=((ay2-ay1)*(ax2-ax1)).min((by2-by1)*(bx2-bx1));inter/area
}

/// Return a packed RGB with bit 24 set for sufficiently uniform perimeters.
fn surface(data:&[u8],w:usize,h:usize)->u32 {
    if w<4||h<4||w.checked_mul(h).filter(|&n|n<=16384).and_then(|n|n.checked_mul(4))!=Some(data.len()){return 0;}
    let mut sides=[Vec::with_capacity(w),Vec::with_capacity(w),Vec::with_capacity(h),Vec::with_capacity(h)];
    for x in 0..w {sides[0].push(x*4);sides[1].push(((h-1)*w+x)*4);}
    for y in 0..h {sides[2].push(y*w*4);sides[3].push((y*w+w-1)*4);}
    let total=2*(w+h); let mut rgb=[0u8;3];
    for c in 0..3 {let mut hist=[0usize;256];for &i in sides.iter().flatten(){hist[data[i+c] as usize]+=1;}let mut acc=0;for (v,n) in hist.iter().enumerate(){acc+=n;if acc>total/2{rgb[c]=v as u8;break;}}}
    let mut count=0;for side in &sides {let n=side.iter().filter(|&&i|data[i+3]>=250&&(0..3).all(|c|data[i+c].abs_diff(rgb[c])<=18)).count();if n*4<side.len()*3{return 0;}count+=n;}
    if count*100<total*86{return 0;} 0x1000000|((rgb[0] as u32)<<16)|((rgb[1] as u32)<<8)|rgb[2] as u32
}
#[no_mangle] pub extern "C" fn flat_surface(w:usize,h:usize)->u32 {let n=match w.checked_mul(h).and_then(|v|v.checked_mul(4)){Some(n) if n<=CAP=>n,_=>return 0};BUFFER.with(|b|surface(&b.borrow()[..n],w,h))}
#[cfg(test)] mod surface_tests {use super::*;#[test]fn solid(){assert_eq!(surface(&vec![255;16*16*4],16,16),0x1ffffff);}#[test]fn transparent(){assert_eq!(surface(&vec![0;16*16*4],16,16),0);}#[test]fn boundary(){let mut b=vec![255;16*16*4];for x in 0..16 {b[x*4..x*4+3].fill(0);}assert_eq!(surface(&b,16,16),0);}}
