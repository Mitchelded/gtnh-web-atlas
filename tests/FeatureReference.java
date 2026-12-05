import java.util.Random;

/** Java-side vectors for the seed-only rules, with no Minecraft world. */
public class FeatureReference {
    private static Random rawSeed(long seed) {
        return new Random(seed ^ 0x5DEECE66DL);
    }

    public static void main(String[] args) {
        long[] seeds = {42L, -558190010725359702L, Long.MIN_VALUE, Long.MAX_VALUE};
        for (long seed : seeds) {
            Random origin = rawSeed(seed);
            long mx = origin.nextLong(), mz = origin.nextLong();
            for (int x = -115; x <= 115; x++) {
                for (int z = -115; z <= 115; z++) {
                    if (Math.floorMod(x * 31 + z, 83) != 0) continue;
                    Random slime = new Random(seed + (long) (x * x * 4987142) + (long) (x * 5947611)
                            + (long) (z * z) * 4392871L + (long) (z * 389711) ^ 987234911L);
                    Random mine = rawSeed(seed ^ x * mx ^ z * mz);
                    mine.nextInt();
                    boolean shaft = mine.nextDouble() < 0.004 && mine.nextInt(80) < Math.max(Math.abs(x), Math.abs(z));
                    long region = seed + x * 341873128712L + z * 132897987541L;
                    Random portal = new Random(region + 34222645L);
                    String at = portal.nextInt(1600) == 0
                            ? (x * 16 + 8 + portal.nextInt(16)) + "," + (z * 16 + 8 + portal.nextInt(16)) : "-";
                    Random village = new Random(region + 10387312L);
                    System.out.printf("chunk\t%d\t%d\t%d\t%b\t%b\t%s\t%d,%d%n", seed, x, z,
                            slime.nextInt(10) == 0, shaft, at, (x * 50 + village.nextInt(20)) * 16 + 8,
                            (z * 50 + village.nextInt(20)) * 16 + 8);
                }
            }
            for (int x : new int[] {-1874999, -32769, 65537, 1874999}) {
                int z = x + 967;
                Random slime = new Random(seed + (long) (x * x * 4987142) + (long) (x * 5947611)
                        + (long) (z * z) * 4392871L + (long) (z * 389711) ^ 987234911L);
                System.out.printf("slime\t%d\t%d\t%d\t%b%n", seed, x, z, slime.nextInt(10) == 0);
            }
            Random stronghold = new Random(seed);
            double angle = stronghold.nextDouble() * Math.PI * 2.0;
            for (int index = 0; index < 3; index++) {
                double distance = (1.25 + stronghold.nextDouble()) * 32.0;
                System.out.printf("stronghold\t%d\t%d\t%d,%d%n", seed, index,
                        Math.round(Math.cos(angle) * distance) * 16 + 8,
                        Math.round(Math.sin(angle) * distance) * 16 + 8);
                angle += 2.0 * Math.PI / 3.0;
            }
        }
    }
}
