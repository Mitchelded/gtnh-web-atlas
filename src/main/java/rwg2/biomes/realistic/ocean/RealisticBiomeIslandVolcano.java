package rwg2.biomes.realistic.ocean;

import rwg2.biomes.realistic.RealisticBiomeBase;

public abstract class RealisticBiomeIslandVolcano extends RealisticBiomeBase {
    protected RealisticBiomeIslandVolcano(int id, int biome, float temperature) {
        super(id, biome, temperature);
    }

    public abstract boolean canGenerateAtHeight(float height);
}
