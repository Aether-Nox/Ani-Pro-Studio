#![no_std]
// Binary search sorted LF records. Values may follow an ASCII tab.
#[panic_handler]
fn panic(_: &core::panic::PanicInfo)->! {loop {core::hint::spin_loop()}}
fn locate(data:&[u8], key:&[u8])->i32 {
    let (mut lo,mut hi)=(0,data.len());
    while lo<hi {
        let mut at=lo+(hi-lo)/2;
        while at>lo && data[at-1]!=10 {at-=1}
        let mut n=0;
        while at+n<data.len() && data[at+n]>32 && n<key.len() && data[at+n]==key[n] {n+=1}
        let end=at+n==data.len() || data[at+n]<=32;
        if end && n==key.len(){return at as i32}
        if end || (n<key.len() && data[at+n]<key[n]) {
            while at<hi && data[at]!=10 {at+=1}
            lo=at+1;
        } else {hi=at}
    }
    -1
}

#[cfg(target_arch="wasm32")]
#[no_mangle]
pub unsafe extern "C" fn search(p:*const u8,size:usize,q:*const u8,n:usize)->i32 {
    locate(core::slice::from_raw_parts(p,size),core::slice::from_raw_parts(q,n))
}

// No allocation or retained JNI handles. Both buffers are private direct ByteBuffers.
// The caller bounds input sizes, the JVM supplies the actual byte capacities.
#[cfg(target_os="android")]
#[no_mangle]
pub unsafe extern "system" fn Java_com_mangapro_mobile_ShieldIndex_lookup(
    env:*const *const usize,_obj:usize,table:usize,key:usize,n:i32
)->i32{
    let address:unsafe extern "system" fn(*const *const usize,usize)->*const u8=core::mem::transmute(*(*env).add(230));
    let capacity:unsafe extern "system" fn(*const *const usize,usize)->i64=core::mem::transmute(*(*env).add(231));
    let size=capacity(env,table);
    if size<=0 || size>67108864 || n<1 || n>253 || capacity(env,key)<n as i64{return -2}
    let p=address(env,table);
    let q=address(env,key);
    if p.is_null() || q.is_null(){return -2}
    let data=core::slice::from_raw_parts(p,size as usize);
    let host=core::slice::from_raw_parts(q,n as usize);
    let mut pos=0;
    for i in 0..host.len(){
        if host[i]==b'.' {
            if locate(data,&host[pos..])>=0{return 1}
            pos=i+1;
        }
    }
    0
}
