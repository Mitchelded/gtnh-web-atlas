package net.minecraft.world.biome;

public final class BiomeGenBase {
    private static final BiomeGenBase[] BIOMES = new BiomeGenBase[65_536];
    public final int biomeID;
    public final float temperature;

    public BiomeGenBase(int id, float temperature) {
        this.biomeID = id;
        this.temperature = temperature;
        BIOMES[id] = this;
    }

    public static BiomeGenBase getBiome(int id) {
        return BIOMES[id];
    }

    public int getIntRainfall() {
        return 0;
    }
}
