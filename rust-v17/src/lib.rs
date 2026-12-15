//! V17-only scanner. Compare decoded RGBA words including alpha, never luma.
//! The caller transfers at most a 1024 x 256 strip at a time.
use std::cell::RefCell;
const CAPACITY: usize = 1024 * 256;

thread_local! {
    static PIXELS: RefCell<Box<[u32]>> =
        RefCell::new(vec![0; CAPACITY].into_boxed_slice());
}

#[no_mangle]
pub extern "C" fn pixels_ptr() -> *mut u32 {
    PIXELS.with(|p| p.borrow_mut().as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn capacity() -> usize {
    CAPACITY
}

#[inline]
fn matching_block(block: &[u32], color: u32) -> bool {
    debug_assert_eq!(block.len(), 16);
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    {
        use std::arch::wasm32::*;
        let target = u32x4_splat(color);
        let mut diff = u32x4_splat(0);
        for four in block.chunks_exact(4) {
            // SAFETY: each chunk contains exactly 16 readable bytes. Unaligned
            // reads are allowed. JS cannot change the buffer during this call.
            let v = unsafe { v128_load(four.as_ptr().cast()) };
            diff = v128_or(diff, v128_xor(v, target));
        }
        !v128_any_true(diff)
    }
    #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
    block.iter().all(|&pixel| pixel == color)
}

// Count identical pixels from either edge without reordering/copying the rows.
fn solid_run(pixels: &[u32], reverse: bool) -> usize {
    if pixels.is_empty() {
        return 0;
    }
    let mut rest = pixels;
    let color = if reverse {
        pixels[pixels.len() - 1]
    } else {
        pixels[0]
    };
    while rest.len() >= 16 {
        let start = if reverse { rest.len() - 16 } else { 0 };
        if !matching_block(&rest[start..start + 16], color) {
            break;
        }
        rest = if reverse { &rest[..start] } else { &rest[16..] };
    }
    let tail = if reverse {
        rest.iter().rev().take_while(|&&p| p == color).count()
    } else {
        rest.iter().take_while(|&&p| p == color).count()
    };
    pixels.len() - rest.len() + tail
}

#[no_mangle]
pub extern "C" fn solid_pixels(len: usize, reverse: bool) -> i32 {
    if len == 0 || len > CAPACITY {
        return -1;
    }
    PIXELS.with(|p| solid_run(&p.borrow()[..len], reverse) as i32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_bounds() {
        assert_eq!(solid_pixels(0, false), -1);
        assert_eq!(solid_pixels(CAPACITY + 1, true), -1);
        assert_eq!(solid_pixels(usize::MAX, false), -1);
        assert_eq!(solid_pixels(CAPACITY, false), CAPACITY as i32);
    }

    #[test]
    fn never_loses_a_mark_at_a_block_boundary() {
        for len in [1, 15, 16, 17, 32, 33, 97, 257] {
            let mut words = vec![0xffab_cdef; len];
            for i in 0..len {
                words[i] ^= 1 << (i % 32);
                for reverse in [true, false] {
                    let mut iter = words.clone();
                    if reverse {
                        iter.reverse();
                    }
                    let expected = iter.iter().take_while(|&&p| p == iter[0]).count();
                    assert_eq!(solid_run(&words, reverse), expected);
                }
                words[i] ^= 1 << (i % 32);
            }
        }
    }
}
