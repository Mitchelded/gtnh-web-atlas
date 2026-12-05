package atlas;

/** Java's 48-bit LCG, kept explicit because the browser class library's Random ignores its seed. */
public final class SeededRandom {
    private static final long MULTIPLIER = 0x5DEECE66DL;
    private static final long MASK = (1L << 48) - 1;
    private long state;

    public SeededRandom(long seed) {
        state = (seed ^ MULTIPLIER) & MASK;
    }

    private int next(int bits) {
        state = (state * MULTIPLIER + 11L) & MASK;
        return (int) (state >>> (48 - bits));
    }

    public long nextLong() {
        return ((long) next(32) << 32) + next(32);
    }

    public double nextDouble() {
        return (((long) next(26) << 27) + next(27)) * 0x1.0p-53;
    }
}
