// RUN Safety 3D shoes: the shape, colours and cutting pattern of each shoe, and which parts it has.
// No words and no prices here. Part names and details: content/shoe-parts.json. Other words: content/strings.json (keys s3d_...).
// Prices and product text: content/product-text.json, as everywhere else on the site.
// "id" must be the product's page address (slug). "parts" lists the part ids the 3D builder makes for that shoe.

export const LOOKS = [
  {
    id: 'sgr-34',
    // single-density PU sole -> one sole part; no side panel
    parts: ['vamp', 'quarterR', 'quarterL', 'tongue', 'collar', 'lining', 'eyelets', 'laces', 'badge',
            'toecap', 'midplate', 'counter', 'board', 'footbed', 'outsole'],
    // Colours and proportions, matched by eye to studio-photos/clean/SGR34-*.png
    look: {
      leather: 0x0b0b0d, pebble: 0.2, grain: 38, gloss: .5, shine: .7, collar: 0x0d0d0f, tongue: 0x0c0c0e, lining: 0x39393b, panel: null,
      soleTop: 0x121215, soleBottom: 0x121215, footbed: 0x2a2b31,
      stitch: 0x8f929b, lace: '#141416', laceFleck: '#c4c7cf', badgeText: '#d9dbe0', badgeBg: '#26272c',
      shape: { shaftHeight: 1.0, toeHeight: 1.0, lug: 'chevron' },
      // The real side photo, laid onto the model (files in static/3d/assets, made by ../3d-shoes/tools/make-textures.py).
      // x0, y0, w, h say which part of the shoe the picture covers, in shoe units (1 = 10 cm).
      photo: { side: 'sgr34-side.jpg', mask: 'sgr34-side-mask.png', x0: -0.2, y0: -0.05, w: 3.3, h: 2.05, gain: 1.25,
               heel: 'sgr34-heel.png', heelGrain: 'sgr34-heel-grain.png', heelRect: [-0.1227, 0.6552, 0.7424, 1.1129], heelGrainSize: [0.7424, 0.5568],
               // Stitch rows measured in the side photo, as [x, y] points: the two quilting rows of the collar (lower, upper)
               // and the double row under the collar (upper, lower). The stitches made round the back of the heel follow
               // these lines, so they meet the photo's own rows on the two sides.
               rows: {
                 quilt: [[[.04, 1.3415], [.095, 1.319], [.153, 1.2904], [.216, 1.262], [.29, 1.2329], [.367, 1.2058], [.446, 1.1819], [.529, 1.1647], [.609, 1.1492], [.65, 1.1475], [.73, 1.1518], [.812, 1.1644], [.892, 1.1839], [.973, 1.2115]],
                         [[.057, 1.5175], [.114, 1.5026], [.186, 1.473], [.251, 1.4371], [.321, 1.4036], [.392, 1.3668], [.474, 1.3332], [.549, 1.3084], [.615, 1.3032], [.693, 1.3082], [.781, 1.3231], [.868, 1.3417]]],
                 under: [[[.017, 1.1127], [.056, 1.0962], [.109, 1.0739], [.171, 1.051], [.235, 1.0237], [.303, 1.0008], [.398, .9636], [.478, .9341], [.559, .9069]],
                         [[.017, 1.0854], [.043, 1.0738], [.091, 1.0532], [.148, 1.0314], [.21, 1.005], [.28, .9778], [.362, .9457], [.445, .9163], [.53, .8877]]],
                // the tab at the bottom of the lacing: its edge in the photo (the dark line under the cut leather; behind the badge it is
                // carried on straight) and the x at which that edge crosses the top of the shoe; then its two seams the same way
                tab: { edge: [[1.5, 1.046], [1.62, .952], [1.7087, .8822], [1.7605, .8565], [1.8113, .8293], [1.8563, .8119], [1.9015, .7948], [1.9478, .7811], [1.9953, .7726],
                              [2.0338, .7683], [2.0723, .7712], [2.1101, .7787], [2.1463, .792], [2.1716, .8061], [2.1924, .8262], [2.2125, .8471], [2.2236, .8629], [2.228, .8715]],
                       top: 2.238,
                       seams: [{ line: [[1.8904, .8221], [1.9346, .8087], [1.9988, .7955], [2.0408, .7941], [2.0707, .7975], [2.095, .8013], [2.1222, .8109], [2.1477, .8212],
                                        [2.1686, .8335], [2.1861, .8495], [2.1996, .8644], [2.21, .8798]], top: 2.219 },
                               { line: [[1.8971, .8418], [1.9421, .8316], [1.981, .8162], [2.0165, .813], [2.0521, .8128], [2.0893, .8198], [2.1095, .8257], [2.1326, .836],
                                        [2.1453, .8438], [2.157, .8518], [2.1703, .8657], [2.18, .8794]], top: 2.195 }] },
               } },
    },
  },
  {
    id: 'srf-666',
    // double-density PU sole -> soft midsole + hard outsole; grey side panel, red stitching
    parts: ['vamp', 'quarterR', 'quarterL', 'sidePanel', 'tongue', 'collar', 'lining', 'eyelets', 'laces', 'badge',
            'toecap', 'midplate', 'counter', 'board', 'footbed', 'midsole', 'outsole'],
    // Colours and proportions, read off the SRF 666 side picture (static/3d/assets/srf666-side.jpg, made by ../3d-shoes/tools/make-textures-srf666.py):
    // double seams with one pale and one red row, the grey lining cloth rolled over the top of the collar (cuff), a grey tread layer
    look: {
      leather: 0x0b0b0d, pebble: 0.2, grain: 38, gloss: .5, shine: .7, collar: 0x0d0d0f, cuff: 0x6e7177, tongue: 0x0e0e10, tongueBack: 0xa82b27, tongueLabel: ['#d8362c', '#404147'], lining: 0x5f636b, panel: 0x74787f, ring: 0x4a4d54,
      soleTop: 0x121215, soleBottom: 0x5b5e65, footbed: 0x5a5e66,
      stitch: 0xc4302f, stitch2: 0xaaa69f, lace: '#1b1b1f', laceFleck: '#c4302f', badgeText: '#e23a30', badgeBg: '#19191c',
      // All lines below are [x, y] points measured in the side picture, in shoe units (1 = 10 cm): x from the back of the heel, y from the ground.
      shape: {
        shaftHeight: 1.0, toeHeight: 1.0, lug: 'block',
        bed: [[-.15, .44], [.4, .43], [.9, .4], [1.3, .33], [1.7, .25], [2.1, .21], [2.5, .215], [2.62, .228], [2.75, .265], [2.9, .35], [3.05, .44]],   // top of the sole under the foot: this sole turns up steeply at the toe, and the leather has to stay inside it
        rim: [[0, 1.6], [.06, 1.61], [.14, 1.56], [.245, 1.475], [.35, 1.425], [.457, 1.405], [.565, 1.425], [.672, 1.475], [.777, 1.555], [.885, 1.645], [.97, 1.69]],   // top edge of the collar
        ridge: [[2.175, .835], [2.245, .812], [2.345, .807], [2.445, .815], [2.545, .818], [2.645, .805], [2.745, .77], [2.845, .705], [2.905, .675], [2.945, .66]],        // top of the toe
        sole: {
          ribs: false, lug: .075, arch: [.86, .96, 1.34, 1.5],
          // top edge of the sole against the leather; the ground line under it; the line between the black layer and the grey one
          rim: [[-.135, .33], [-.12, .4], [-.1, .48], [-.07, .54], [-.03, .565], [0, .562], [.1, .537], [.2, .512], [.3, .496], [.4, .487], [.5, .49], [.6, .5], [.7, .505], [.8, .494], [.9, .47], [1.0, .442], [1.1, .412],
                [1.2, .385], [1.3, .36], [1.4, .337], [1.5, .32], [1.6, .306], [1.7, .296], [1.8, .288], [1.9, .283], [2.0, .28], [2.1, .28], [2.2, .283], [2.3, .29], [2.4, .3], [2.5, .316], [2.6, .34], [2.7, .375],
                [2.8, .425], [2.9, .5], [2.95, .562], [2.98, .6], [3.01, .6], [3.04, .57]],
          gnd: [[-.14, .3], [-.1, .12], [-.05, .04], [.02, 0], [.3, 0], [2.28, 0], [2.36, .05], [2.6, .11], [2.75, .17], [2.86, .24], [2.95, .32], [3.04, .46]],
          int: [[-.14, .27], [-.12, .24], [-.06, .212], [0, .197], [.12, .179], [.24, .167], [.4, .162], [.54, .163], [.6, .172], [.66, .19], [.72, .21], [.78, .235], [.84, .258], [.9, .283], [.96, .298], [1.02, .294],
                [1.14, .278], [1.26, .256], [1.38, .233], [1.5, .208], [1.58, .19], [1.64, .155], [1.7, .122], [1.76, .108], [1.86, .105], [1.98, .115], [2.1, .126], [2.22, .143], [2.34, .172], [2.46, .201],
                [2.58, .242], [2.7, .291], [2.82, .352], [2.94, .421], [3.04, .5]],
          rows: [[.04, .11], [.425, .175], [.78, .1], [1.65, .15], [1.935, .085], [2.18, .1], [2.465, .135], [2.705, .075]],   // tread blocks along the side: [middle, half length] (used only if the traced tread below is taken out)
          // The tread underneath, traced on the sole photo (studio-photos/clean/SRF666-sole.png, toe up, outer side on the left).
          // Every point is [x, y] in pixels of that picture. ends: y of the heel end and of the toe tip. along: [y in the picture, x on the shoe],
          // where the grooves between the side lugs fall. left, right: [y, x] down the two edges of the sole. blocks: outlines that reach the ground.
          // rings: a block with a hollow, [outer line, inner line]. low: [how far it stands out, outline] for bars that do not reach the ground.
          // oval: middle x, middle y, half width, half height, how far it stands out.
          tread: {
            ends: [1838, 200],
            along: [[367, 2.78], [465, 2.615], [633, 2.305], [755, 2.05], [888, 1.825], [1057, 1.5], [1345, .88], [1457, .64], [1640, .25]],
            left: [[200, 1040], [215, 960], [250, 905], [300, 860], [350, 822], [400, 792], [450, 765], [500, 747], [550, 733], [600, 725], [650, 718], [700, 713], [750, 710], [800, 709], [850, 710], [900, 713], [950, 718], [1000, 723], [1050, 730], [1100, 745], [1150, 762], [1220, 768], [1300, 775], [1400, 778], [1500, 787], [1600, 797], [1650, 810], [1700, 825], [1750, 852], [1800, 905], [1825, 960], [1838, 1010]],
            right: [[200, 1080], [215, 1150], [250, 1197], [300, 1253], [350, 1278], [400, 1297], [450, 1310], [500, 1322], [550, 1330], [600, 1333], [650, 1333], [700, 1332], [750, 1328], [800, 1323], [850, 1315], [900, 1305], [950, 1293], [1000, 1275], [1050, 1262], [1100, 1250], [1150, 1246], [1300, 1245], [1350, 1250], [1400, 1258], [1450, 1264], [1500, 1267], [1600, 1265], [1650, 1255], [1700, 1245], [1750, 1227], [1800, 1185], [1825, 1110], [1838, 1030]],
            blocks: [
              [[925, 238], [1155, 222], [1200, 238], [910, 260]], [[900, 272], [1210, 250], [1235, 272], [880, 297]], [[860, 312], [1235, 287], [1260, 310], [850, 335]], [[845, 352], [950, 340], [948, 362], [832, 378]],
              [[820, 395], [935, 382], [925, 405], [808, 418]], [[745, 500], [897, 457], [850, 600], [725, 627]], [[715, 660], [833, 620], [833, 727], [710, 743]], [[708, 773], [837, 753], [847, 887], [712, 867]],
              [[712, 903], [850, 920], [857, 1055], [728, 1057]], [[1190, 337], [1270, 330], [1298, 405], [1225, 458], [1203, 395]], [[1152, 545], [1298, 418], [1330, 480], [1328, 540]], [[1132, 567], [1328, 578], [1333, 712], [1300, 727], [1185, 685]],
              [[1170, 835], [1262, 742], [1322, 758], [1314, 885], [1228, 915]], [[1085, 935], [1240, 968], [1268, 1000], [1258, 1052], [1157, 1052]], [[1000, 370], [1130, 352], [1050, 440]], [[1160, 352], [1191, 470], [1120, 535], [1064, 462]],
              [[968, 375], [1032, 465], [982, 592], [882, 568]], [[1040, 483], [1150, 640], [988, 606]], [[912, 618], [1170, 695], [1003, 762]], [[874, 612], [972, 797], [866, 750]],
              [[867, 752], [967, 800], [874, 860]], [[1040, 797], [1185, 707], [1240, 725], [1140, 820]], [[1025, 810], [1140, 840], [1175, 925], [1080, 910]], [[992, 822], [1022, 892], [965, 931], [934, 856]],
              [[1022, 892], [1052, 962], [994, 1006], [965, 931]], [[934, 856], [965, 931], [907, 970], [877, 890]], [[965, 931], [994, 1006], [937, 1050], [907, 970]], [[790, 1320], [930, 1320], [935, 1525], [790, 1447]],
              [[790, 1467], [940, 1545], [945, 1640], [795, 1640]], [[1105, 1320], [1245, 1320], [1262, 1500], [1105, 1435]], [[1108, 1460], [1258, 1535], [1255, 1640], [1112, 1640]], [[940, 1345], [980, 1345], [985, 1440], [945, 1470]],
              [[1055, 1345], [1095, 1345], [1092, 1470], [1050, 1440]], [[815, 1655], [1000, 1655], [975, 1688], [830, 1690]], [[1100, 1655], [1250, 1655], [1238, 1690], [1075, 1690]], [[835, 1700], [985, 1700], [1010, 1722], [850, 1722]],
              [[1070, 1700], [1232, 1700], [1220, 1722], [1050, 1722]], [[860, 1732], [1215, 1732], [1205, 1752], [872, 1752]], [[885, 1762], [1195, 1762], [1180, 1782], [900, 1782]], [[915, 1790], [1170, 1790], [1150, 1806], [935, 1806]],
            ],
            rings: [[[[1020, 1455], [1085, 1500], [1090, 1640], [1033, 1693], [970, 1640], [965, 1502]], [[1022, 1487], [1060, 1513], [1062, 1625], [1031, 1658], [1000, 1625], [996, 1513]]]],
            low: [[.02, [[785, 1105], [897, 1105], [897, 1145], [785, 1145]]], [.02, [[795, 1175], [902, 1175], [902, 1215], [795, 1215]]], [.02, [[800, 1245], [907, 1245], [907, 1290], [800, 1290]]],
                  [.02, [[1105, 1095], [1217, 1095], [1217, 1135], [1105, 1135]]], [.02, [[1105, 1165], [1215, 1165], [1215, 1205], [1105, 1205]]], [.02, [[1105, 1237], [1222, 1237], [1222, 1280], [1105, 1280]]]],
            oval: [1005, 1197, 88, 50, .012],
          },
        },
      },
      // The side picture, laid onto the model. floor: how pale a pixel must be to count as studio floor and not as sole (this sole is grey).
      // The cutting pattern: where the pieces of the upper end, so that each cut edge of the model lies on the seam the picture shows.
      cut: {
        // bottom edge of the collar: along the top of the heel piece, along the top of the strap, then up the grey panel to the eyelet strip
        collarEdge: [[-.1, 1.065], [-.01, 1.02], [.1, .965], [.2, .91], [.22, .897], [.4, .89], [.6, .87], [.8, .845], [1.0, .815], [1.15, .79], [1.28, .775], [1.4, .835], [1.5, .885], [1.62, .94], [1.75, 1.0]],
        // the eyelet strip: its back edge, from its top corner down to the tab, and its slanting top end, from that corner to the lace line
        stay: { edge: [[1.06, 1.49], [1.1, 1.44], [1.2, 1.335], [1.3, 1.235], [1.4, 1.118], [1.5, 1.035], [1.6, .955], [1.7, .872], [1.75, .835]], end: [[1.06, 1.49], [1.25, 1.57]] },
        // the slanting seam: the raised edge of the vamp's wing, from the sole up to the tab
        seam: [[1.33, .345], [1.36, .4], [1.415, .5], [1.48, .6], [1.57, .7], [1.66, .78], [1.75, .835]],
        // the two valleys of the quilting (the middle line between each one's pale row and red row, gap = distance between the two rows)
        // and the x at which they cross
        valleys: [
          { gap: .022, line: [[-.12, 1.39], [.04, 1.386], [.06, 1.373], [.098, 1.351], [.113, 1.342], [.15, 1.326], [.2, 1.308], [.25, 1.292], [.295, 1.281], [.4, 1.281], [.5, 1.279], [.6, 1.28], [.665, 1.275], [.704, 1.264],
                               [.75, 1.235], [.8, 1.185], [.84, 1.135], [.865, 1.105], [.9, 1.03], [.93, .965], [.96, .9], [.99, .845], [1.02, .805]] },
          { gap: .025, line: [[-.12, 1.168], [.01, 1.164], [.059, 1.1365], [.093, 1.1175], [.135, 1.0945], [.193, 1.0705], [.255, 1.0495], [.321, 1.0345], [.393, 1.0225], [.459, 1.0185], [.526, 1.0195], [.599, 1.0255],
                               [.665, 1.0345], [.713, 1.0475], [.752, 1.0585], [.791, 1.0725], [.833, 1.0965], [.865, 1.105], [.9, 1.135], [.95, 1.17], [1.0, 1.21], [1.05, 1.25], [1.1, 1.29], [1.15, 1.325], [1.19, 1.35]] },
        ],
        cross: .865,
        // the grey panel: its top edge (against the smooth leather under the badge) and its bottom edge (against the strap)
        panel: { top: [[1.28, .775], [1.62, .94]], bottom: [[1.28, .775], [1.55, .705]] },
        rings: [[1.92, .907], [1.684, 1.062], [1.46, 1.239], [1.28, 1.398]],      // the four D-rings, from the bottom one up
        badge: { at: [1.452, 1.008], size: [.3, .1], angle: -41 },                 // middle, length and width, slant in degrees
        ride: { badge: 'collar' },                                                 // the badge sits on the collar piece here
        slots: { collar: { p: [-1.87, 1.55] }, tongue: { p: [1.8, 1.6] } },               // on a tall screen the open ring gives these two a little more room: this shoe's vamp and collar are wider
      },
      // The side picture, laid onto the model. floor: how pale a pixel must be to count as studio floor and not as sole (this sole is grey).
      photo: { side: 'srf666-side.jpg', mask: 'srf666-side-mask.png', x0: -0.2, y0: -0.05, w: 3.3, h: 2.05, gain: 1.2, floor: [.66, .82],
               plainTone: true,   // some of the thread is red: keep thread out of the soft colour used where the picture cannot reach
               // the back of the heel, which the side picture cannot show (made by tools/make-heel-back.py)
               heel: 'srf666-heel.png', heelGrain: 'srf666-heel-grain.png', heelRect: [-0.1283, 0.5006, 0.6887, 1.2483], heelGrainSize: [0.6887, 0.5165],
               // Stitch rows measured in the picture. under: the double row along the top of the heel piece (upper pale, lower red); the made
               // stitches round the back of the heel follow them. tab: the edge of the tab at the bottom of the lacing and its two seams
               // (outer pale, inner red), each with the x at which it crosses the top of the shoe.
               rows: {
                 under: [[[-.02, .99], [-.008, .986], [.016, .967], [.034, .957], [.054, .948], [.071, .939], [.194, .878], [.234, .848], [.257, .832], [.283, .812], [.299, .8], [.314, .787], [.34, .764], [.363, .742], [.385, .72], [.445, .646], [.466, .616]],
                         [[-.02, .962], [.018, .942], [.036, .932], [.056, .921], [.075, .911], [.131, .878], [.151, .867], [.21, .83], [.234, .816], [.26, .798], [.273, .786], [.296, .77], [.322, .747], [.336, .732], [.355, .714], [.38, .69], [.404, .662], [.426, .636], [.447, .607]]],
                 tab: { edge: [[1.75, .835], [1.8, .805], [1.85, .787], [1.9, .773], [1.95, .765], [2.0, .762], [2.05, .765], [2.09, .775], [2.12, .79], [2.15, .815], [2.168, .85], [2.175, .88]], top: 2.18,
                        seams: [{ line: [[1.74, .875], [1.8, .845], [1.85, .825], [1.9, .808], [1.95, .798], [2.0, .795], [2.05, .8], [2.08, .815], [2.1, .83], [2.12, .855], [2.133, .88], [2.14, .9]], top: 2.147 },
                                { line: [[1.72, .905], [1.8, .865], [1.85, .84], [1.9, .822], [1.95, .81], [2.0, .808], [2.05, .82], [2.08, .84], [2.1, .865], [2.11, .888], [2.116, .902]], top: 2.122 }] },
               } },
    },
  },
];
