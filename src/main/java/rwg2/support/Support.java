package rwg2.support;
import java.util.ArrayList;
import rwg2.biomes.realistic.RealisticBiomeBase;
import net.minecraft.world.biome.BiomeGenBase;
public final class Support {
    public enum BiomePlacement { CORE, BORDER, COLD_BORDER, HOT_BORDER, VERY_COLD_BORDER, VERY_HOT_BORDER, LITTORAL, SMALL, ISLAND, SMALL_ISLAND, LARGE_ISLAND }
    public static final BiomeGenBase lavaCaveMarkerBiome = null;
    public static final RealisticBiomeBase volcanoIsland = null;
    public static final RealisticBiomeBase oceanDeep = RealisticBiomeBase.byId(56);
    public static final RealisticBiomeBase oceanDeepCold = RealisticBiomeBase.byId(56);
    public static final RealisticBiomeBase oceanDeepHot = RealisticBiomeBase.byId(57);
    public static final RealisticBiomeBase oceanDeepSnow = RealisticBiomeBase.byId(55);
    public static final RealisticBiomeBase oceanDeepWet = RealisticBiomeBase.byId(58);
    public static final RealisticBiomeBase oceanShallowCold = RealisticBiomeBase.byId(52);
    public static final RealisticBiomeBase oceanShallowCoral = RealisticBiomeBase.byId(60);
    public static final RealisticBiomeBase oceanShallowHot = RealisticBiomeBase.byId(53);
    public static final RealisticBiomeBase oceanShallowKelp = RealisticBiomeBase.byId(59);
    public static final RealisticBiomeBase oceanShallowSnow = RealisticBiomeBase.byId(51);
    public static final RealisticBiomeBase oceanShallowTemperate = RealisticBiomeBase.byId(52);
    public static final RealisticBiomeBase oceanShallowWet = RealisticBiomeBase.byId(54);
    public static final RealisticBiomeBase taintedLand = RealisticBiomeBase.byId(119);
    public static final ArrayList<RealisticBiomeBase> biomes_snow = list(79);
    public static final ArrayList<RealisticBiomeBase> biomes_cold = list(70, 71, 73, 84, 86, 88, 90, 93, 103, 105, 106, 117, 118);
    public static final ArrayList<RealisticBiomeBase> biomes_hot = list(64, 66, 67, 68, 75, 77, 85, 91, 97, 99, 100, 107);
    public static final ArrayList<RealisticBiomeBase> biomes_wet = list(62, 76, 80, 82, 96, 104);
    public static final ArrayList<RealisticBiomeBase> biomes_small = list(119);
    public static final ArrayList<RealisticBiomeBase> biomes_test = list();
    public static final BiomeLists snow = new BiomeLists();
    public static final BiomeLists cold = new BiomeLists();
    public static final BiomeLists hot = new BiomeLists();
    public static final BiomeLists wet = new BiomeLists();
    public static final class BiomeLists {
        public final ArrayList<RealisticBiomeBase> core = list();
        public final ArrayList<RealisticBiomeBase> border = list();
        public final ArrayList<RealisticBiomeBase> coldBorder = list();
        public final ArrayList<RealisticBiomeBase> hotBorder = list();
        public final ArrayList<RealisticBiomeBase> veryColdBorder = list();
        public final ArrayList<RealisticBiomeBase> veryHotBorder = list();
        public final ArrayList<RealisticBiomeBase> littoral = list();
        public final ArrayList<RealisticBiomeBase> small = list();
        public final ArrayList<RealisticBiomeBase> island = list();
        public final ArrayList<RealisticBiomeBase> smallIsland = list();
        public final ArrayList<RealisticBiomeBase> largeIsland = list();
    }
    static {
        snow.core.addAll(list(79));
        snow.hotBorder.addAll(list(65, 72, 116));
        snow.veryHotBorder.addAll(list(122, 123));
        snow.small.addAll(list(49, 119));
        snow.smallIsland.addAll(list(98, 120));
        cold.core.addAll(list(70, 71, 73, 84, 86, 88, 90, 93, 103, 105, 106, 117, 118));
        cold.coldBorder.addAll(list(95));
        cold.hotBorder.addAll(list(87, 109));
        cold.veryHotBorder.addAll(list(124, 125));
        cold.small.addAll(list(50, 78, 119));
        cold.smallIsland.addAll(list(83, 121));
        hot.core.addAll(list(64, 66, 67, 68, 75, 77, 85, 91, 97, 99, 100, 107));
        hot.coldBorder.addAll(list(69));
        hot.hotBorder.addAll(list(89));
        hot.veryColdBorder.addAll(list(126));
        hot.small.addAll(list(114, 115, 119));
        hot.smallIsland.addAll(list(113));
        hot.largeIsland.addAll(list(36));
        wet.core.addAll(list(62, 76, 80, 82, 96, 104));
        wet.coldBorder.addAll(list(101, 110));
        wet.veryColdBorder.addAll(list(127, 128));
        wet.littoral.addAll(list(63, 74, 92, 94, 108, 111));
        wet.small.addAll(list(102, 119));
        wet.smallIsland.addAll(list(48, 112));
        wet.largeIsland.addAll(list(81));
    }
    private static ArrayList<RealisticBiomeBase> list(int... ids) {
        ArrayList<RealisticBiomeBase> values = new ArrayList<>();
        for (int id : ids) values.add(RealisticBiomeBase.byId(id));
        return values;
    }
}
