package atlas;

import org.teavm.jso.JSExport;
import rwg2.world.ChunkManagerRealistic;

public final class Engine {
    private static ChunkManagerRealistic manager;

    private Engine() {}

    public static void main(String[] args) {}

    @JSExport
    public static void setSeed(String seed) {
        manager = new ChunkManagerRealistic(Long.parseLong(seed), true);
    }

    @JSExport
    public static int biomeAt(int x, int z) {
        return manager.getBiomeDataAt(x, z).baseBiome.biomeID;
    }
}
