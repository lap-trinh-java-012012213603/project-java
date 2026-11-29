import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.*;
import java.awt.geom.Ellipse2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.util.Iterator;
import java.util.Random;

/**
 * Generates clean, valid baseline RGB JPEG images for AnalogHub MinIO seeding.
 * Compatible with browser <img> rendering AND Java ImageIO.read() / OpenCV Stage-1 QC.
 */
public class GenerateSeedJpegs {

    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException("Usage: java GenerateSeedJpegs.java <outputDir>");
        }
        File outDir = new File(args[0]);
        outDir.mkdirs();

        // 1. Lab cover images (5)
        String[][] labs = {
                {"lab-1.jpg", "Nang Film Lab - Quan 1", "#C6613F", "#E8B87D", "#261F1C"},
                {"lab-2.jpg", "Buong Toi Sai Gon", "#2B4141", "#5E8C61", "#141D1D"},
                {"lab-3.jpg", "Zone 5 Analog - Ha Noi", "#8C3B2B", "#D9A679", "#221C18"},
                {"lab-4.jpg", "Ho Guom Film House", "#385F71", "#F2C572", "#1B2A32"},
                {"lab-5.jpg", "Song Han Film Lab", "#A65336", "#6497B1", "#1E272E"}
        };
        for (int i = 0; i < labs.length; i++) {
            writeFilmArtwork(new File(outDir, labs[i][0]), 960, 640, i + 10,
                    Color.decode(labs[i][2]), Color.decode(labs[i][3]), Color.decode(labs[i][4]),
                    labs[i][1], "C-41 / ECN-2 / B&W", true);
        }

        // 2. Marketplace equipment images (8 products + 2 secondary)
        String[][] mkt = {
                {"mkt-nikon-fm2n.jpg", "Nikon FM2n Chrome", "#2E2E2E", "#D6CFC7", "#8B4513"},
                {"mkt-nikon-fm2n-2.jpg", "Nikkor 50mm f/1.4 AI-S", "#3A3632", "#C6613F", "#1A1816"},
                {"mkt-leica-m6.jpg", "Leica M6 TTL 0.72", "#1F1F1F", "#B5A68C", "#A62626"},
                {"mkt-leica-m6-2.jpg", "Leica M6 Top Plate", "#2B2B2B", "#D9D4CE", "#141414"},
                {"mkt-contax-t2.jpg", "Contax T2 Titanium", "#7B7872", "#EAE4DA", "#4A5240"},
                {"mkt-rolleiflex.jpg", "Rolleiflex 3.5F Planar", "#242A2E", "#B8A99A", "#C6613F"},
                {"mkt-zeiss-50.jpg", "Zeiss Planar 50mm f/1.4", "#1C252C", "#D0A96B", "#3A4E59"},
                {"mkt-portra-pack.jpg", "Kodak Portra 400 (5 Rolls)", "#E09F3E", "#FFF3B0", "#9E2A2B"},
                {"mkt-contax-flash.jpg", "Contax TLA 200 Flash", "#434A54", "#AAB2BD", "#C6613F"},
                {"mkt-paterson-tank.jpg", "Paterson Darkroom Tank", "#3B2820", "#D1603D", "#1E1612"}
        };
        for (int i = 0; i < mkt.length; i++) {
            writeEquipmentArtwork(new File(outDir, mkt[i][0]), 960, 720, i + 100,
                    Color.decode(mkt[i][2]), Color.decode(mkt[i][3]), Color.decode(mkt[i][4]),
                    mkt[i][1]);
        }

        // 3. Avatars (5)
        String[][] avatars = {
                {"avatar-customer.jpg", "GH", "#C6613F", "#F4ECE4"},
                {"avatar-seller.jpg", "MQ", "#2B5B4E", "#EDF5F2"},
                {"avatar-labowner.jpg", "HN", "#6B4E71", "#F5EEF7"},
                {"avatar-expert.jpg", "TT", "#3D5A80", "#EDF3FA"},
                {"avatar-admin.jpg", "AD", "#4A4E69", "#F2F2F7"}
        };
        for (String[] av : avatars) {
            writeAvatar(new File(outDir, av[0]), 256, 256, av[1], Color.decode(av[2]), Color.decode(av[3]));
        }

        // 4. Archive Roll 1 (Dalat Mist - Portra 400 - 6 frames) + Roll 2 (Saigon Neon - CineStill 800T - 4 frames)
        String[][] frames = {
                {"roll1_f01", "#E07A5F", "#F2CC8F", "#3D405B", "01", "Dalat Morning Pine"},
                {"roll1_f02", "#588157", "#DAD7CD", "#344E41", "02", "Tuyen Lam Mist"},
                {"roll1_f03", "#D4A373", "#FEFAE0", "#BC6C25", "03", "Golden Hour Cafe"},
                {"roll1_f04", "#C6613F", "#F4D58D", "#708D81", "04", "Vintage Vespa Street"},
                {"roll1_f05", "#457B9D", "#A8DADC", "#1D3557", "05", "Rainy Window Frame"},
                {"roll1_f06", "#B56576", "#EAAC8B", "#355070", "06", "Sunset Ridge"},
                {"roll2_f01", "#0F2027", "#E94560", "#00D2FF", "01", "District 1 Neon"},
                {"roll2_f02", "#1A1A2E", "#F9A826", "#16213E", "02", "Late Night Pho"},
                {"roll2_f03", "#231942", "#BE95C4", "#5E548E", "03", "Metro Overpass"},
                {"roll2_f04", "#101820", "#FEE715", "#C6613F", "04", "Headlight Trails"}
        };

        for (int i = 0; i < frames.length; i++) {
            String base = frames[i][0];
            Color c1 = Color.decode(frames[i][1]);
            Color c2 = Color.decode(frames[i][2]);
            Color c3 = Color.decode(frames[i][3]);
            String num = frames[i][4];
            String caption = frames[i][5];

            writeFilmArtwork(new File(outDir, base + "_orig.jpg"), 1200, 800, 300 + i, c1, c2, c3, caption, "FRAME #" + num, false);
            writeFilmArtwork(new File(outDir, base + "_web.jpg"), 960, 640, 300 + i, c1, c2, c3, caption, "FRAME #" + num, false);
            writeFilmArtwork(new File(outDir, base + "_thumb.jpg"), 420, 280, 300 + i, c1, c2, c3, caption, "#" + num, false);
        }

        writeContactSheet(new File(outDir, "roll1_contact.jpg"), frames, 0, 6, "KODAK PORTRA 400 · DALAT MIST");
        writeContactSheet(new File(outDir, "roll2_contact.jpg"), frames, 6, 4, "CINESTILL 800T · SAIGON NIGHT");

        int poolCount = generatePoolAssets(new File(outDir, "pool"));
        System.out.println("Generated seed JPEGs in " + outDir.getAbsolutePath()
                + " (52 demo + " + poolCount + " pool = " + (52 + poolCount) + " files)");
    }

    private static int generatePoolAssets(File poolDir) throws IOException {
        poolDir.mkdirs();
        int count = 0;

        // 1. Pool Avatars (32)
        String[] initialsPool = {
                "GH", "MQ", "HN", "TT", "AD", "AL", "BH", "CK",
                "DL", "DT", "HL", "HT", "KA", "KH", "LD", "LN",
                "MA", "MT", "NA", "ND", "NP", "NT", "PA", "PL",
                "QA", "QT", "TA", "TH", "TM", "TN", "VA", "VH"
        };
        String[][] avatarPalettes = {
                {"#C6613F", "#F4ECE4"}, {"#2B5B4E", "#EDF5F2"}, {"#6B4E71", "#F5EEF7"}, {"#3D5A80", "#EDF3FA"},
                {"#8C3B2B", "#FAF0E6"}, {"#3A5A40", "#E9F5EC"}, {"#7F4F24", "#FDF3E7"}, {"#264653", "#E8F4F6"},
                {"#6D597A", "#F6EFF8"}, {"#B56576", "#FDF0F3"}, {"#355070", "#EEF3FA"}, {"#4A4E69", "#F2F2F7"},
                {"#9C6644", "#FBF4EE"}, {"#2A9D8F", "#E9F8F6"}, {"#E76F51", "#FFF1EC"}, {"#588157", "#EFF6EF"}
        };
        for (int i = 0; i < 32; i++) {
            String[] pal = avatarPalettes[i % avatarPalettes.length];
            String fileName = String.format("avatar-%02d.jpg", i + 1);
            writeAvatar(new File(poolDir, fileName), 256, 256, initialsPool[i], Color.decode(pal[0]), Color.decode(pal[1]));
            count++;
        }

        // 2. Pool Lab Covers (20)
        String[][] labThemes = {
                {"Saigon Analog Darkroom", "#C6613F", "#E8B87D", "#261F1C"},
                {"Hanoi Silver Gelatin", "#2B4141", "#5E8C61", "#141D1D"},
                {"Dalat Pine Film House", "#3A5A40", "#DAD7CD", "#1B2A1E"},
                {"Hue Heritage Lab", "#6B4E71", "#D9A679", "#221824"},
                {"Danang Coastal Scan", "#385F71", "#F2C572", "#1B2A32"},
                {"Cho Lon Cine Lab", "#8C3B2B", "#E09F3E", "#221C18"},
                {"Tay Ho Noritsu Studio", "#264653", "#A8DADC", "#14232B"},
                {"Binh Thanh Film Bar", "#7F4F24", "#DDB892", "#261A0E"},
                {"Phu Nhuan Frontier Lab", "#4A4E69", "#C9ADA7", "#22223B"},
                {"Ba Dinh Archive Lab", "#3D5A80", "#E0FBFC", "#1D2D44"}
        };
        for (int i = 0; i < 20; i++) {
            String[] t = labThemes[i % labThemes.length];
            String title = t[0] + " #" + (i + 1);
            String fileName = String.format("lab-%02d.jpg", i + 1);
            writeFilmArtwork(new File(poolDir, fileName), 960, 640, 1000 + i,
                    Color.decode(t[1]), Color.decode(t[2]), Color.decode(t[3]),
                    title, "C-41 / ECN-2 / B&W / E-6", true);
            count++;
        }

        // 3. Pool Marketplace Equipment (30 across 5 categories)
        String[][] mktPool = {
                // 01-10: CAMERA_BODY
                {"CAMERA_BODY", "Nikon FM2n Chrome", "#2E2E2E", "#D6CFC7", "#8B4513"},
                {"CAMERA_BODY", "Leica M6 TTL Black", "#1F1F1F", "#B5A68C", "#A62626"},
                {"CAMERA_BODY", "Canon AE-1 Program", "#282828", "#DCDCDC", "#C6613F"},
                {"CAMERA_BODY", "Olympus OM-1 Silver", "#323639", "#E5E2DC", "#2A6F97"},
                {"CAMERA_BODY", "Pentax K1000 SE", "#3B2820", "#D6CFC7", "#A47148"},
                {"CAMERA_BODY", "Contax T2 Titanium", "#7B7872", "#EAE4DA", "#4A5240"},
                {"CAMERA_BODY", "Minolta X-700 Black", "#1E1E24", "#A9A9B2", "#E63946"},
                {"CAMERA_BODY", "Rolleiflex 3.5F Planar", "#242A2E", "#B8A99A", "#C6613F"},
                {"CAMERA_BODY", "Hasselblad 500C/M", "#212529", "#CED4DA", "#C6613F"},
                {"CAMERA_BODY", "Mamiya RB67 Pro-S", "#2B2D42", "#8D99AE", "#EF233C"},
                // 11-17: LENS
                {"LENS", "Nikkor 50mm f/1.4 AI-S", "#202225", "#B8B8C0", "#E09F3E"},
                {"LENS", "Zeiss Planar 50mm f/1.4", "#1C252C", "#D0A96B", "#3A4E59"},
                {"LENS", "Leica Summicron 35mm", "#1B1B1E", "#D9D4CE", "#A62626"},
                {"LENS", "Canon FD 50mm f/1.4", "#242426", "#C8C8CE", "#2A9D8F"},
                {"LENS", "Zuiko 28mm f/2.8", "#2B2D2F", "#D4D2CC", "#457B9D"},
                {"LENS", "SMC Pentax-M 50mm f/1.7", "#232528", "#C2B9B0", "#8D5B4C"},
                {"LENS", "Minolta Rokkor 58mm f/1.4", "#222629", "#CECECA", "#C6613F"},
                // 18-22: FILM_ROLL
                {"FILM_ROLL", "Kodak Portra 400 (5-Pack)", "#E09F3E", "#FFF3B0", "#9E2A2B"},
                {"FILM_ROLL", "Kodak Gold 200 (3-Pack)", "#D97706", "#FEF08A", "#92400E"},
                {"FILM_ROLL", "CineStill 800T 135", "#1E293B", "#38BDF8", "#E11D48"},
                {"FILM_ROLL", "Ilford HP5 Plus 400", "#1F2937", "#F3F4F6", "#10B981"},
                {"FILM_ROLL", "Fujifilm Superia 400", "#166534", "#BBF7D0", "#DC2626"},
                // 23-26: FLASH_ACCESSORY
                {"FLASH_ACCESSORY", "Contax TLA 200 Flash", "#434A54", "#AAB2BD", "#C6613F"},
                {"FLASH_ACCESSORY", "Nikon SB-24 Speedlight", "#2C3038", "#9CA3AF", "#D97706"},
                {"FLASH_ACCESSORY", "Sekonic L-308X Meter", "#1F2937", "#E5E7EB", "#3B82F6"},
                {"FLASH_ACCESSORY", "Peak Design Slide Strap", "#374151", "#D1D5DB", "#B45309"},
                // 27-30: DARKROOM_GEAR
                {"DARKROOM_GEAR", "Paterson 2-Reel Tank", "#3B2820", "#D1603D", "#1E1612"},
                {"DARKROOM_GEAR", "Jobo 1520 UniTank", "#1F2421", "#DC2626", "#495057"},
                {"DARKROOM_GEAR", "Kaiser Film Loupe 8x", "#212529", "#ADB5BD", "#E09F3E"},
                {"DARKROOM_GEAR", "CineStill Cs41 Kit", "#2B2D42", "#F4A261", "#2A9D8F"}
        };
        for (int i = 0; i < mktPool.length; i++) {
            String[] m = mktPool[i];
            String fileName = String.format("mkt-%02d.jpg", i + 1);
            writeCategoryEquipmentArtwork(new File(poolDir, fileName), 960, 720, 2000 + i,
                    m[0], Color.decode(m[2]), Color.decode(m[3]), Color.decode(m[4]), m[1]);
            count++;
        }

        // 4. Pool Archive Frames (30 triplets = 90 files)
        String[][] frameThemes = {
                {"#E07A5F", "#F2CC8F", "#3D405B", "Morning Pine"},
                {"#588157", "#DAD7CD", "#344E41", "Lake Mist"},
                {"#D4A373", "#FEFAE0", "#BC6C25", "Golden Cafe"},
                {"#C6613F", "#F4D58D", "#708D81", "Old Street"},
                {"#457B9D", "#A8DADC", "#1D3557", "Rainy Glass"},
                {"#B56576", "#EAAC8B", "#355070", "Sunset Ridge"},
                {"#0F2027", "#E94560", "#00D2FF", "Saigon Neon"},
                {"#1A1A2E", "#F9A826", "#16213E", "Night Market"},
                {"#231942", "#BE95C4", "#5E548E", "Overpass Dusk"},
                {"#101820", "#FEE715", "#C6613F", "Light Trails"},
                {"#2B2D42", "#EDF2F4", "#111111", "Silver B&W"},
                {"#3D3D3D", "#D6D6D6", "#1A1A1A", "Monochrome Alley"},
                {"#2A9D8F", "#E9C46A", "#264653", "Coastal Morning"},
                {"#E76F51", "#F4A261", "#264653", "Harbor Boats"},
                {"#6D597A", "#E56B6F", "#355070", "Twilight Rooftop"}
        };
        String[][] poolFrameEntries = new String[30][6];
        for (int i = 0; i < 30; i++) {
            String[] ft = frameThemes[i % frameThemes.length];
            String num = String.format("%02d", i + 1);
            String caption = ft[3] + " #" + num;
            poolFrameEntries[i] = new String[]{
                    "frame-" + num, ft[0], ft[1], ft[2], num, caption
            };
            Color c1 = Color.decode(ft[0]);
            Color c2 = Color.decode(ft[1]);
            Color c3 = Color.decode(ft[2]);
            writeFilmArtwork(new File(poolDir, "frame-" + num + "_orig.jpg"), 1200, 800, 3000 + i, c1, c2, c3, caption, "FRAME #" + num, false);
            writeFilmArtwork(new File(poolDir, "frame-" + num + "_web.jpg"), 960, 640, 3000 + i, c1, c2, c3, caption, "FRAME #" + num, false);
            writeFilmArtwork(new File(poolDir, "frame-" + num + "_thumb.jpg"), 420, 280, 3000 + i, c1, c2, c3, caption, "#" + num, false);
            count += 3;
        }

        // 5. Pool Contact Sheets (12)
        String[] contactHeaders = {
                "KODAK PORTRA 400 · DALAT", "CINESTILL 800T · SAIGON", "ILFORD HP5 · HANOI",
                "KODAK GOLD 200 · HOI AN", "FUJI C200 · HUE", "VISION3 250D · PHU QUOC",
                "EKTAR 100 · HA GIANG", "PORTRA 160 · NHA TRANG", "DELTA 3200 · NIGHT WALK",
                "PROVIA 100F · SAPA", "SUPERIA 400 · CAN THO", "ULTRAMAX 400 · DANANG"
        };
        for (int i = 0; i < 12; i++) {
            int offset = (i * 2) % 24;
            writeContactSheet(new File(poolDir, String.format("contact-%02d.jpg", i + 1)),
                    poolFrameEntries, offset, 6, contactHeaders[i]);
            count++;
        }

        // 6. Pool Proof-of-Delivery (10)
        for (int i = 0; i < 10; i++) {
            writeDocumentCardArtwork(new File(poolDir, String.format("pod-%02d.jpg", i + 1)), 800, 600, 4000 + i,
                    new Color(238, 245, 240), new Color(34, 102, 68),
                    "DELIVERED · PROOF #" + String.format("%02d", i + 1),
                    "AnalogHub Logistics · Parcel Handover Confirmed");
            count++;
        }

        // 7. Pool Dispute & KYC Evidences (12)
        for (int i = 0; i < 12; i++) {
            writeDocumentCardArtwork(new File(poolDir, String.format("evidence-%02d.jpg", i + 1)), 800, 600, 5000 + i,
                    new Color(248, 242, 236), new Color(158, 62, 42),
                    "EVIDENCE INSPECTION #" + String.format("%02d", i + 1),
                    "AnalogHub Verification & Dispute Attachment");
            count++;
        }

        // 8. Pool Community / Article / Chat Covers (12)
        String[][] commThemes = {
                {"#3D405B", "#F2CC8F", "#242538", "Darkroom Guide"},
                {"#6B4E71", "#F4D58D", "#2E2131", "Portra Metering"},
                {"#2B5B4E", "#E9C46A", "#17332B", "Camera Check"},
                {"#8C3B2B", "#DAD7CD", "#261915", "Film Basics"},
                {"#264653", "#A8DADC", "#12232A", "Scanner Compare"},
                {"#588157", "#FEFAE0", "#283B27", "Street Photowalk"}
        };
        for (int i = 0; i < 12; i++) {
            String[] ct = commThemes[i % commThemes.length];
            writeFilmArtwork(new File(poolDir, String.format("community-%02d.jpg", i + 1)), 960, 640, 6000 + i,
                    Color.decode(ct[0]), Color.decode(ct[1]), Color.decode(ct[2]),
                    ct[3] + " #" + (i + 1), "AnalogHub Community Editorial", true);
            count++;
        }

        return count;
    }

    private static void writeFilmArtwork(
            File outFile, int w, int h, int seed,
            Color c1, Color c2, Color c3,
            String title, String subtitle, boolean showTextBanner
    ) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        GradientPaint gp = new GradientPaint(0, 0, c1, w, h, c2);
        g.setPaint(gp);
        g.fillRect(0, 0, w, h);

        // Soft sun/bokeh circles & horizon hills for realistic photograph silhouette
        Random rnd = new Random(seed * 997L);
        g.setColor(new Color(c2.getRed(), c2.getGreen(), c2.getBlue(), 140));
        int sunX = (int) (w * (0.25 + 0.5 * rnd.nextDouble()));
        int sunY = (int) (h * (0.22 + 0.28 * rnd.nextDouble()));
        int sunR = Math.max(40, w / 6);
        g.fill(new Ellipse2D.Double(sunX - sunR, sunY - sunR, sunR * 2.0, sunR * 2.0));

        // Layered hills / urban silhouette
        g.setColor(c3);
        int baseHorizon = (int) (h * 0.62);
        Polygon hill = new Polygon();
        hill.addPoint(0, h);
        hill.addPoint(0, baseHorizon);
        for (int x = 0; x <= w; x += w / 6) {
            int dy = (int) ((rnd.nextDouble() - 0.5) * h * 0.16);
            hill.addPoint(x, baseHorizon + dy);
        }
        hill.addPoint(w, baseHorizon);
        hill.addPoint(w, h);
        g.fillPolygon(hill);

        // Subtle bokeh accents
        for (int b = 0; b < 10; b++) {
            int bx = rnd.nextInt(w);
            int by = rnd.nextInt(h);
            int br = Math.max(8, w / (18 + rnd.nextInt(16)));
            g.setColor(new Color(255, 248, 235, 35 + rnd.nextInt(45)));
            g.fill(new Ellipse2D.Double(bx, by, br, br));
        }

        // Subtle film grain texture
        for (int s = 0; s < (w * h) / 40; s++) {
            int gx = rnd.nextInt(w);
            int gy = rnd.nextInt(h);
            int v = rnd.nextBoolean() ? 255 : 0;
            g.setColor(new Color(v, v, v, 14));
            g.fillRect(gx, gy, 2, 2);
        }

        if (showTextBanner) {
            g.setColor(new Color(20, 18, 16, 155));
            g.fillRoundRect(w / 20, h - h / 4, w - w / 10, h / 6, 18, 18);
            g.setColor(Color.WHITE);
            g.setFont(new Font("SansSerif", Font.BOLD, Math.max(16, w / 28)));
            g.drawString(title, w / 12, h - h / 7);
            g.setColor(new Color(235, 225, 210));
            g.setFont(new Font("SansSerif", Font.PLAIN, Math.max(12, w / 42)));
            g.drawString(subtitle, w / 12, h - h / 10);
        }

        g.dispose();
        saveJpeg(img, outFile, 0.90f);
    }

    private static void writeEquipmentArtwork(
            File outFile, int w, int h, int seed,
            Color bodyColor, Color metalColor, Color accentColor,
            String label
    ) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        // Warm editorial studio background
        GradientPaint bg = new GradientPaint(0, 0, new Color(246, 243, 238), w, h, new Color(233, 226, 216));
        g.setPaint(bg);
        g.fillRect(0, 0, w, h);

        // Subtle studio pedestal shadow
        g.setColor(new Color(40, 34, 28, 30));
        g.fill(new Ellipse2D.Double(w * 0.22, h * 0.72, w * 0.56, h * 0.08));

        // Stylized classic camera silhouette
        double bw = w * 0.48;
        double bh = h * 0.34;
        double bx = (w - bw) / 2.0;
        double by = h * 0.34;

        g.setColor(metalColor);
        g.fill(new RoundRectangle2D.Double(bx + bw * 0.28, by - bh * 0.16, bw * 0.44, bh * 0.22, 16, 16));
        g.fill(new RoundRectangle2D.Double(bx, by, bw, bh * 0.28, 18, 18));

        g.setColor(bodyColor);
        g.fill(new RoundRectangle2D.Double(bx, by + bh * 0.22, bw, bh * 0.78, 22, 22));

        // Lens barrel & glass
        double lr = bh * 0.48;
        double cx = w / 2.0;
        double cy = by + bh * 0.60;
        g.setColor(metalColor);
        g.fill(new Ellipse2D.Double(cx - lr * 1.12, cy - lr * 1.12, lr * 2.24, lr * 2.24));
        g.setColor(new Color(28, 28, 30));
        g.fill(new Ellipse2D.Double(cx - lr * 0.94, cy - lr * 0.94, lr * 1.88, lr * 1.88));
        g.setColor(accentColor);
        g.setStroke(new BasicStroke(4f));
        g.draw(new Ellipse2D.Double(cx - lr * 0.76, cy - lr * 0.76, lr * 1.52, lr * 1.52));
        g.setColor(new Color(255, 255, 255, 70));
        g.fill(new Ellipse2D.Double(cx - lr * 0.45, cy - lr * 0.48, lr * 0.55, lr * 0.35));

        // Editorial label footer
        g.setColor(new Color(38, 34, 30));
        g.setFont(new Font("SansSerif", Font.BOLD, 28));
        FontMetrics fm = g.getFontMetrics();
        g.drawString(label, (w - fm.stringWidth(label)) / 2, (int) (h * 0.89));

        g.dispose();
        saveJpeg(img, outFile, 0.92f);
    }

    private static void writeCategoryEquipmentArtwork(
            File outFile, int w, int h, int seed, String category,
            Color bodyColor, Color metalColor, Color accentColor, String label
    ) throws IOException {
        if ("CAMERA_BODY".equals(category)) {
            writeEquipmentArtwork(outFile, w, h, seed, bodyColor, metalColor, accentColor, label);
            return;
        }
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        GradientPaint bg = new GradientPaint(0, 0, new Color(246, 243, 238), w, h, new Color(231, 224, 214));
        g.setPaint(bg);
        g.fillRect(0, 0, w, h);

        g.setColor(new Color(40, 34, 28, 28));
        g.fill(new Ellipse2D.Double(w * 0.25, h * 0.72, w * 0.50, h * 0.08));

        double cx = w / 2.0;
        double cy = h * 0.46;
        if ("LENS".equals(category)) {
            double r = h * 0.25;
            g.setColor(bodyColor);
            g.fill(new Ellipse2D.Double(cx - r, cy - r, r * 2, r * 2));
            g.setColor(metalColor);
            g.setStroke(new BasicStroke(8f));
            g.draw(new Ellipse2D.Double(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7));
            g.setColor(new Color(22, 26, 34));
            g.fill(new Ellipse2D.Double(cx - r * 0.65, cy - r * 0.65, r * 1.3, r * 1.3));
            g.setColor(accentColor);
            g.setStroke(new BasicStroke(4f));
            g.draw(new Ellipse2D.Double(cx - r * 0.50, cy - r * 0.50, r, r));
            g.setColor(new Color(255, 255, 255, 75));
            g.fill(new Ellipse2D.Double(cx - r * 0.35, cy - r * 0.38, r * 0.45, r * 0.28));
        } else if ("FILM_ROLL".equals(category)) {
            double bw = w * 0.26;
            double bh = h * 0.44;
            double bx = cx - bw / 2.0;
            double by = cy - bh / 2.0;
            g.setColor(bodyColor);
            g.fill(new RoundRectangle2D.Double(bx, by, bw, bh, 20, 20));
            g.setColor(metalColor);
            g.fill(new RoundRectangle2D.Double(bx + 18, by + 24, bw - 36, bh * 0.45, 12, 12));
            g.setColor(accentColor);
            g.fillRect((int) (bx + 18), (int) (by + bh * 0.58), (int) (bw - 36), 14);
            g.setColor(new Color(50, 50, 54));
            g.fill(new RoundRectangle2D.Double(cx - bw * 0.16, by - 26, bw * 0.32, 30, 8, 8));
        } else if ("FLASH_ACCESSORY".equals(category)) {
            double bw = w * 0.22;
            double bh = h * 0.44;
            double bx = cx - bw / 2.0;
            double by = cy - bh / 2.0;
            g.setColor(bodyColor);
            g.fill(new RoundRectangle2D.Double(bx, by, bw, bh, 18, 18));
            g.setColor(metalColor);
            g.fill(new RoundRectangle2D.Double(bx - 20, by - 12, bw + 40, bh * 0.34, 14, 14));
            g.setColor(new Color(255, 250, 235));
            g.fill(new RoundRectangle2D.Double(bx - 6, by + 4, bw + 12, bh * 0.22, 8, 8));
            g.setColor(accentColor);
            g.fill(new Ellipse2D.Double(cx - 12, by + bh * 0.65, 24, 24));
        } else {
            double bw = w * 0.32;
            double bh = h * 0.44;
            double bx = cx - bw / 2.0;
            double by = cy - bh / 2.0;
            g.setColor(bodyColor);
            g.fill(new RoundRectangle2D.Double(bx, by, bw, bh, 20, 20));
            g.setColor(accentColor);
            g.fill(new RoundRectangle2D.Double(bx - 12, by - 16, bw + 24, bh * 0.24, 14, 14));
            g.setColor(metalColor);
            g.fill(new RoundRectangle2D.Double(cx - bw * 0.28, by - 36, bw * 0.56, 26, 10, 10));
        }

        g.setColor(new Color(38, 34, 30));
        g.setFont(new Font("SansSerif", Font.BOLD, 28));
        FontMetrics fm = g.getFontMetrics();
        g.drawString(label, (w - fm.stringWidth(label)) / 2, (int) (h * 0.89));

        g.dispose();
        saveJpeg(img, outFile, 0.92f);
    }

    private static void writeDocumentCardArtwork(
            File outFile, int w, int h, int seed,
            Color bg, Color accent, String title, String subtitle
    ) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        g.setColor(bg);
        g.fillRect(0, 0, w, h);

        g.setColor(Color.WHITE);
        g.fill(new RoundRectangle2D.Double(w * 0.08, h * 0.12, w * 0.84, h * 0.76, 24, 24));
        g.setColor(accent);
        g.setStroke(new BasicStroke(3f));
        g.draw(new RoundRectangle2D.Double(w * 0.08, h * 0.12, w * 0.84, h * 0.76, 24, 24));

        g.fill(new RoundRectangle2D.Double(w * 0.08, h * 0.12, w * 0.84, h * 0.14, 24, 24));
        g.setColor(Color.WHITE);
        g.setFont(new Font("SansSerif", Font.BOLD, 24));
        g.drawString(title, (int) (w * 0.13), (int) (h * 0.21));

        g.setColor(new Color(70, 68, 65));
        g.setFont(new Font("SansSerif", Font.PLAIN, 18));
        g.drawString(subtitle, (int) (w * 0.13), (int) (h * 0.36));

        Random rnd = new Random(seed * 313L);
        g.setColor(new Color(225, 222, 218));
        for (int line = 0; line < 5; line++) {
            int lw = (int) (w * (0.45 + 0.25 * rnd.nextDouble()));
            g.fillRoundRect((int) (w * 0.13), (int) (h * (0.44 + line * 0.075)), lw, 16, 8, 8);
        }

        g.dispose();
        saveJpeg(img, outFile, 0.90f);
    }

    private static void writeAvatar(File outFile, int w, int h, String initials, Color bg, Color fg) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(bg);
        g.fillRect(0, 0, w, h);
        g.setColor(fg);
        g.setFont(new Font("SansSerif", Font.BOLD, w / 3));
        FontMetrics fm = g.getFontMetrics();
        int x = (w - fm.stringWidth(initials)) / 2;
        int y = ((h - fm.getHeight()) / 2) + fm.getAscent();
        g.drawString(initials, x, y);
        g.dispose();
        saveJpeg(img, outFile, 0.90f);
    }

    private static void writeContactSheet(File outFile, String[][] frames, int offset, int count, String header) throws IOException {
        int w = 1200, h = 900;
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(new Color(22, 20, 19));
        g.fillRect(0, 0, w, h);

        g.setColor(new Color(230, 168, 86));
        g.setFont(new Font("Monospaced", Font.BOLD, 22));
        g.drawString(header, 48, 56);

        int cols = 3;
        int cellW = 340, cellH = 226, gap = 36;
        for (int i = 0; i < count; i++) {
            int col = i % cols;
            int row = i / cols;
            int x = 48 + col * (cellW + gap);
            int y = 95 + row * (cellH + 64);

            Color c1 = Color.decode(frames[offset + i][1]);
            Color c2 = Color.decode(frames[offset + i][2]);
            g.setPaint(new GradientPaint(x, y, c1, x + cellW, y + cellH, c2));
            g.fillRect(x, y, cellW, cellH);

            g.setColor(new Color(220, 210, 195));
            g.setFont(new Font("Monospaced", Font.PLAIN, 16));
            g.drawString("#" + frames[offset + i][4] + " " + frames[offset + i][5], x, y + cellH + 24);
        }
        g.dispose();
        saveJpeg(img, outFile, 0.90f);
    }

    private static void saveJpeg(BufferedImage img, File outFile, float quality) throws IOException {
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpg");
        ImageWriter writer = writers.next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(quality);
        try (ImageOutputStream ios = ImageIO.createImageOutputStream(outFile)) {
            writer.setOutput(ios);
            writer.write(null, new IIOImage(img, null, null), param);
        } finally {
            writer.dispose();
        }
    }
}
