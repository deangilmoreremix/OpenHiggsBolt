# Cut the element stills used by the compositions out of the 2x-4x screenshots in stills/.
# Boxes are (x, y, w, h). "css" boxes are CSS pixels of a DSF-4 screenshot, "px" boxes are image pixels. Nothing is upscaled.
import shutil, subprocess, os
os.makedirs('public', exist_ok=True)
def cut(name, src, box, k=1):
    x, y, w, h = [int(v * k) for v in box]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'stills/{src}.png', '-vf', f'crop={w}:{h}:{x}:{y}', '-update', '1', '-frames:v', '1', f'public/{name}.png'], check=True)
def css(name, src, box): cut(name, src, box, 4)
def copy(name, src=None): shutil.copy(f'stills/{src or name}.png', f'public/{name}.png')

for i in range(21): copy(f'th{i}')
cut('wa', 'w_a', (58, 70, 2200, 930)); cut('wb', 'w_b', (58, 70, 2200, 930)); css('wc', 'pub0', (100, 80, 900, 380))
cut('w_accent', 'w_b', (2340, 560, 1200, 380))
cut('sec_page', 's4', (1600, 416, 2192, 2408)); cut('out_a', 's5', (300, 390, 1300, 1000)); cut('out_b', 's6', (300, 0, 1300, 1000))
css('wr_read', 'wr1', (297, 112, 420, 72)); css('wr_name', 'wr1', (338, 368, 300, 80)); css('wr_desc', 'wr1', (338, 528, 420, 80))
css('wr_pic1', 'wr_approve', (983, 487, 135, 96)); css('wr_pic2', 'wr_approve', (487, 487, 135, 96))
for i in range(3):
    cut(f'wr_t{i}', f'wr_d{i}', (68, 72, 956, 684)); cut(f'wr_c{i}', f'wr_d{i}', (0, 0, 1092, 880))
cut('yt', 'yt0', (64, 168, 1774, 999))
cut('iv0', 'iv0', (0, 0, 1880, 1456)); cut('iv1', 'iv1', (0, 224, 1880, 1456)); cut('iv2', 'iv2', (0, 0, 1880, 1456)); cut('iv3', 'iv3', (0, 120, 1880, 1456))
for i in range(5): copy(f'lf{i}')
for n, b in dict(v_head=(440, 218, 560, 60), v_player=(416, 288, 608, 342), v_text=(540, 640, 360, 24), v_fields=(598, 670, 244, 93), v_consent=(436, 770, 566, 74), v_btns=(562, 852, 302, 46)).items(): css(n, 'vr_review', b)
for i in range(14): copy(f'vr_rec{i:02d}')
css('l_stats', 'leads', (105, 204, 1230, 87)); css('l_head', 'leads', (340, 378, 960, 20)); css('l_csv', 'leads', (1176, 326, 143, 33))
for r in range(5): css(f'l_r{r}', 'leads', (340, 402 + 29 * r, 960, 29))
copy('p_draft'); cut('p_pub_r', 'p_pub', (2900, 0, 2116, 228)); cut('p_name', 'p_link', (0, 112, 1600, 152)); cut('p_ok', 'p_link', (0, 420, 2300, 80))
for i in range(4): copy(f'pl{i}')
css('pl_rows', 'pltab2', (110, 128, 420, 188))
copy('q_qr'); copy('q_social')
cut('sp_who', 'sp_who', (0, 0, 1500, 260)); cut('sp_live', 'sp_live', (0, 0, 1500, 272))
tiles = [(0, 0), (2, 0), (3, 0), (0, 1), (1, 1), (2, 1), (0, 2), (1, 2), (2, 2)]
for i, (c, r) in enumerate(tiles): css(f'an{i}', 'an', ([105, 416, 727, 1037][c], [204, 303, 402][r], 298, 86))
css('ab_orig', 'pub0', (110, 140, 345, 86)); css('ab1', 'ab1', (150, 424, 382, 62)); css('ab0', 'ab1', (920, 178, 382, 60)); css('ab2', 'ab1', (528, 178, 382, 60))
for r in range(6):
    css(f'vh{r}a', 'vh_full', (135, 290 + 78 * r, 250, 40)); css(f'vh{r}b', 'vh_full', (1103, 293 + 78 * r, 202, 34))
cut('vh_yes', 'vh_confirm', (3840, 488, 904, 160))
