package net.minecraft.world;

public final class ChunkCoordIntPair {
    public static long chunkXZ2Int(int x, int z) {
        return (x & 0xFFFFFFFFL) | ((long) z << 32);
    }
}
