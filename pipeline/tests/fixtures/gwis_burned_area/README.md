# GWIS burned area test fixture

Cut from `MCD64A1_burned_area_full_dataset_2002_2025.csv` in the
[zip of the GWIS country profiles](https://data.effis.emergency.copernicus.eu/apps/country.profile/MCD64A1_burned_area_full_dataset_2002_2025.zip),
read on 2026-12-24. How it is read is in
[`docs/design/fires.md`](../../../../docs/design/fires.md).

| File | What was changed |
|---|---|
| `burned_area.csv` | Only 2023 to 2025 of Akrotiri and Dhekelia, Australia, Cyprus, Israel, Malta, Northern Cyprus, Svalbard and Jan Mayen, and Syria; line endings LF instead of CRLF |

European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global Monthly
Burned Area, 2002–2025 [Data set]. Global Wildfire Information System. The data are under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The tests zip it, and build the broken files they need from it, so a fixture never claims to be
real data when it is not.
