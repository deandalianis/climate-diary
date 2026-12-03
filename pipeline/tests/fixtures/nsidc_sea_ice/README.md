# NSIDC Sea Ice Index test fixtures

The 24 monthly extent files of the NSIDC Sea Ice Index (G02135 version 4), copied byte for
byte from `https://noaadata.apps.nsidc.org/NOAA/G02135/{north|south}/monthly/data/` on
2026-12-03, all last modified by NSIDC on 2026-12-02. Extent and area are in million square
kilometres, and `-9999` marks a missing value. How they are read is in
[`docs/design/sea-ice.md`](../../../../docs/design/sea-ice.md).

| File | Size | SHA-256 |
|---|---|---|
| `N_01_extent_v4.0.csv` | 2,352 B | `61938dffac6f610d1d9610f70e8fb54fd14dfa93eaeec4047fd6ad13cbe2628f` |
| `N_02_extent_v4.0.csv` | 2,352 B | `cf1df2e3730acdc39831c386fc4c5ae765fc0d661f7466290e9239490422b32e` |
| `N_03_extent_v4.0.csv` | 2,352 B | `01c4fa25d1a4a35aee9558eeecd652564fc91582e35e7b2fcaf8c19ebf56aff7` |
| `N_04_extent_v4.0.csv` | 2,352 B | `31ededc3210d6b30dce1ac5c3bf1009d8ab8faee75d1cdf6a9ff39dcc7fe6e94` |
| `N_05_extent_v4.0.csv` | 2,352 B | `143786739a6f3d5d1a3208fa61f299a4afdff142974dfc973bfd1ee86670dc72` |
| `N_06_extent_v4.0.csv` | 2,352 B | `33f08540d96b62554ebcd8e27030364815be3e0836d03453e9bb078ef4452d0f` |
| `N_07_extent_v4.0.csv` | 2,352 B | `0be2b36d07f5eb3ec2ddb7a8604fcdf508ef718254ae3795c655681b3e567bf4` |
| `N_08_extent_v4.0.csv` | 2,352 B | `099dfed84622912b5dc11d56acfa81193788e0d81a2e751ebeecb16ddb1de504` |
| `N_09_extent_v4.0.csv` | 2,352 B | `3968dfdbe73b8361712da9136cfeff6dbc9a6d87ab3e75daa30cc254615eab1f` |
| `N_10_extent_v4.0.csv` | 2,352 B | `2872d237d9f4e791dbb179fc7caa845126d3e57bdd7471f8f1e4b2a70fbf1498` |
| `N_11_extent_v4.0.csv` | 2,400 B | `806becad371786a5be6d7a369c88e7e17ae3a05371b03c4754f8646294eef215` |
| `N_12_extent_v4.0.csv` | 2,352 B | `4bda9d85fd7212bb847dea3a19a5e6a28aa65bb6e38db6a586a88251049ffc94` |
| `S_01_extent_v4.0.csv` | 2,352 B | `ab782f15f3fb878f5c668e29095f200790ca5fa73805508b4ee78a273e3a0a86` |
| `S_02_extent_v4.0.csv` | 2,352 B | `ee9717d02fbc7f5ad66fb6982d3a5cb746c02a011311f2419f1483384ce9f8b3` |
| `S_03_extent_v4.0.csv` | 2,352 B | `569eb0d2eeb49ffb195d623476998aab9d5b0d3f4b9657a34bef7a818556c92f` |
| `S_04_extent_v4.0.csv` | 2,352 B | `0970d41942ff99a4bc15cfba95d7e4ed944db774e9fd79ecbc0af4e7a98d2139` |
| `S_05_extent_v4.0.csv` | 2,361 B | `65bee706e7aabae72e1fc9c8bc37ad21009d1415ff7a49002dab469e2c9b3555` |
| `S_06_extent_v4.0.csv` | 2,352 B | `ccbe22a3b01f37d48405a6f7898fc63fde30e740f45d29d775f526b5ce875b1e` |
| `S_07_extent_v4.0.csv` | 2,352 B | `eabbacf263faf23a01b8db13252a798485a8a5ef4294a6fbdae5aa0c9af9b527` |
| `S_08_extent_v4.0.csv` | 2,352 B | `64c76142efc35e76f8e593d90e958621cee9ca0a104d3b337494deb3dbcdc2e8` |
| `S_09_extent_v4.0.csv` | 2,352 B | `32e94df4721daf475d675490ce81d49d5e99f47e43cad2660c064ab56ba4f01a` |
| `S_10_extent_v4.0.csv` | 2,352 B | `d2c7a305bcc4db50e8cd1d837bbcaa9393fd1012054ea322460464520089808d` |
| `S_11_extent_v4.0.csv` | 2,400 B | `687cd557cc0a14d42a9737e63b78985aa1f19df28e75e0186b0b5e2def7fd3f3` |
| `S_12_extent_v4.0.csv` | 2,352 B | `dafcb0df80ac1fb828ae66bb40f28b10539ace084b0a9fb2e19cef145abe1dc2` |

Citing the data set is a condition of use
([data use](https://nsidc.org/about/data-use-and-copyright)): Fetterer, F., Knowles, K.,
Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T. (2025). Sea Ice Index (G02135,
Version 4) [Data set]. National Snow and Ice Data Center, Boulder, Colorado, USA.
Monthly sea ice extent. [doi:10.7265/a98x-0f50](https://doi.org/10.7265/a98x-0f50).
Accessed 2026-12-03.

Tests that need broken files build them in the test, so a fixture never claims to be real
data when it is not.
