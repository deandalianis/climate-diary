// The tables of the downloads in French, by name: what a row and each column is. The English
// ones: pipeline/schema/tables.json, and ../en/columns.ts for the CSV of a country.
import type { TableTexts } from "../../lib/i18n/server";

export default {
  "country-csv": {
    title: "CSV d’un pays",
    rows: "Une par mesure, courbe et année des séries que montre la page d’un pays.",
    columns: {
      country: "Code ISO 3166-1 alpha-3, code d’une région (regions.json), ou WLD, XAR, XAN.",
      measurement: "Identifiant de la mesure.",
      line: "shown pour la série que montre la page\u202f; comparison pour une courbe tracée à côté.",
      source: "Identifiant de la source de la courbe.",
      year: "Année.",
      value:
        "Valeur du pays\u202f; vide sur les courbes de comparaison et quand l’année n’est pas " +
        "affichée.",
      unit: "Unité de value.",
      anomaly: "Par rapport à la normale 1991–2020 (chaque courbe par rapport à la sienne).",
      anomaly_low: "Borne inférieure de la fourchette à 95\u202f% de l’anomalie.",
      anomaly_high: "Borne supérieure de la fourchette à 95\u202f% de l’anomalie.",
      anomaly_unit: "Unité de l’anomalie.",
      uncertainty: "Incertitude donnée par la source elle-même (NOAA GML)\u202f; sinon vide.",
      stations: "Stations à l’origine de la valeur (séries de stations).",
      boxes: "Mailles à l’origine de la valeur (séries de stations).",
      reason:
        "Pourquoi une année d’une série de stations n’est pas affichée\u202f; vide si elle l’est.",
      land_share:
        "Seulement pour la moyenne mondiale des pays ayant des relevés\u00a0: part des terres " +
        "émergées que couvrent ces pays (docs/design/world-series.md)\u202f; sinon vide.",
      gauged_share:
        "Seulement pour les séries du GPCC\u00a0: part des terres dans des mailles ayant un " +
        "pluviomètre pendant au moins six mois de l’année (docs/design/gpcc-precipitation.md)" +
        "\u202f; sinon vide.",
    },
  },
  "country-series": {
    title: "Séries par pays",
    rows:
      "Une par source, pays ou région, mesure et année\u00a0: toutes les séries annuelles de " +
      "toutes les sources, affichées ou non.",
    columns: {
      source:
        "Identifiant de la source\u00a0: une source de stations (gsoy, ghcnm) pour une série " +
        "calculée à partir de stations, sinon la source de la série elle-même (noaa_gml, " +
        "nsidc_sea_ice, cckp_era5, gpcc, gcb_fossil_co2, gwis_burned_area).",
      country:
        "Code ISO 3166-1 alpha-3, ou WLD (monde), XAR (Arctique), XAN (Antarctique), ou code " +
        "d’une région du monde dans regions.json (XEU Europe, XUE Europe méridionale). Les " +
        "lignes des régions recoupent celles de leurs pays\u00a0: écartez-les avant " +
        "d’additionner des pays ou d’en faire la moyenne.",
      measurement: "Identifiant de la mesure, comme indiqué sous Mesures.",
      year:
        "Année civile (degrés-jours\u00a0: l’année de chauffage ou de climatisation qui s’y " +
        "termine).",
      value:
        "Valeur du pays pour l’année. Pour une série de stations, la normale du pays plus " +
        "l’anomalie\u202f; pour ERA5, la moyenne sur la superficie du pays, non comparable aux " +
        "valeurs des stations\u202f; ses précipitations viennent d’un modèle météorologique et " +
        "leur évolution à long terme n’est pas fiable (docs/design/era5-measurements.md). Vide " +
        "pour les séries de stations de WLD et des régions du monde, qui sont une moyenne " +
        "d’anomalies de pays (docs/design/world-series.md).",
      unit: "Unité de value, uncertainty et normal.",
      uncertainty:
        "Incertitude de la valeur donnée par la source elle-même (CO2 de NOAA GML)\u202f; vide " +
        "pour les autres sources.",
      anomaly:
        "Écart à la normale 1991–2020 (ou rapport à celle-ci, en\u202f% de la normale, pour les " +
        "cumuls de précipitations et le jour le plus arrosé).",
      anomaly_unit:
        "Unité de l’anomalie et de sa fourchette\u00a0: l’unité de la mesure, ou\u202f% of " +
        "normal\u202f; vide quand il n’y a pas d’anomalies.",
      anomaly_low:
        "Borne inférieure de la fourchette bootstrap à 95\u202f% de l’anomalie (séries de " +
        "stations\u202f; vide pour WLD et les régions du monde).",
      anomaly_high:
        "Borne supérieure de la fourchette bootstrap à 95\u202f% de l’anomalie (séries de " +
        "stations\u202f; vide pour WLD et les régions du monde).",
      normal:
        "Normale 1991–2020 du pays\u202f; vide quand la série n’a pas de période de référence, " +
        "et pour les séries de stations de WLD et des régions du monde, qui n’ont pas de valeur " +
        "absolue.",
      stations:
        "Stations prises en compte qui ont une valeur cette année-là (séries de stations " +
        "seulement\u202f; pour WLD et les régions du monde, total de leurs pays).",
      boxes:
        "Mailles du pays qui ont une valeur cette année-là (séries de stations seulement\u202f; " +
        "pour WLD et les régions du monde, total de leurs pays).",
      boxes_ever:
        "Mailles que la série utilise au moins une fois (séries de stations seulement\u202f; " +
        "pour WLD et les régions du monde, total des pays qu’elle peut utiliser).",
      coverage:
        "boxes divisé par boxes_ever, 0 s’il n’y en a aucune (séries de stations " +
        "seulement)\u202f; pour WLD et les régions du monde, part des terres de la région située " +
        "dans les pays dont la moyenne est faite\u202f; pour le GPCC, part des terres dans des mailles " +
        "ayant un pluviomètre pendant au moins six mois de l’année.",
      station_land_share:
        "Part de toutes les terres du pays située dans des mailles ayant une station cette " +
        "année-là, en comptant aussi les mailles qui n’en ont jamais eu (séries de stations des " +
        "pays seulement).",
      shown: "Indique si le site affiche la valeur de cette année.",
      reason:
        "Pourquoi une année d’une série de stations ou du GPCC n’est pas affichée (trop peu de stations, " +
        "trop peu de mailles, trop peu de pluviomètres, pas de normale 1991–2020, entre autres\u202f; voir la page " +
        "Méthodologie)\u202f; vide si elle l’est.",
    },
  },
  "country-decadal": {
    title: "Décennies et normales",
    rows:
      "Une par source, pays ou région, mesure et période\u00a0: chaque décennie (du type " +
      "1991–2000) et les normales sur 30 ans 1961–1990 et 1991–2020, données ou non. Les séries " +
      "de stations et celles d’ERA5 et du GPCC sont dans des tables séparées.",
    columns: {
      source: "Identifiant de la source de la série.",
      country:
        "Code ISO 3166-1 alpha-3, ou WLD, XAR, XAN, ou celui d’une région du monde " +
        "(regions.json).",
      measurement: "Identifiant de la mesure.",
      kind: "decade, ou normal pour une période de 30 ans.",
      first_year: "Première année de la période.",
      last_year: "Dernière année de la période.",
      years: "Années affichées dans la période.",
      value:
        "Moyenne des valeurs affichées de la période\u202f; vide pour les séries de stations de " +
        "WLD et des régions du monde, qui n’ont pas de valeurs.",
      unit: "Unité de value.",
      anomaly: "Moyenne des anomalies affichées de la période, par rapport à 1991–2020.",
      anomaly_unit: "Unité de anomaly et change.",
      change:
        "L’anomalie moins celle de la période précédente (pour 1991–2020, moins celle de " +
        "1961–1990).",
      given:
        "Indique si la période a assez d’années affichées\u00a0: 7 sur 10 pour une décennie, 21 " +
        "sur 30 pour une normale.",
      reason: "Pourquoi la période n’est pas donnée\u202f; vide si elle l’est.",
    },
  },
  "country-trends": {
    title: "Tendances",
    rows:
      "Une par source, pays ou région, mesure et fenêtre\u00a0: since_1971 et record. Les séries " +
      "de stations et celles d’ERA5 et du GPCC sont dans des tables séparées.",
    columns: {
      source: "Identifiant de la source de la série.",
      country:
        "Code ISO 3166-1 alpha-3, ou WLD, XAR, XAN, ou celui d’une région du monde " +
        "(regions.json).",
      measurement: "Identifiant de la mesure.",
      period:
        "since_1971\u00a0: de 1971 à la dernière année que la principale source de stations de " +
        "la mesure affiche dans un pays quelconque (ERA5 s’arrête à la même année, le GPCC en 2019), pour que " +
        "tous les pays soient comparés sur la même période\u202f; record\u00a0: de la première à " +
        "la dernière année affichée de la série.",
      first_year: "Première année de la fenêtre\u202f; vide si rien n’est affiché.",
      last_year:
        "Dernière année de la fenêtre\u202f; vide si rien n’est affiché. Pour since_1971, elle " +
        "peut être postérieure à la dernière année de données de la série.",
      years: "Années affichées dans la fenêtre.",
      anomaly_unit:
        "Unité des anomalies sur lesquelles la tendance est ajustée\u202f; les taux sont dans " +
        "cette unité par décennie.",
      rate:
        "Tendance des anomalies par moindres carrés (MCO)\u202f; vide si la tendance n’est pas " +
        "donnée.",
      rate_low:
        "Borne inférieure de l’intervalle à 95\u202f% de rate, qui tient compte de la " +
        "persistance d’une année à l’autre.",
      rate_high: "Borne supérieure de l’intervalle à 95\u202f% de rate.",
      theil_sen:
        "Tendance de Theil–Sen (médiane des pentes entre paires d’années), pour vérifier rate.",
      mean_year:
        "Année moyenne des années affichées sur lesquelles la tendance est ajustée\u00a0: avec " +
        "mean_anomaly, le point par lequel passe la droite de tendance.",
      mean_anomaly: "Anomalie moyenne de ces années.",
      r1: "Autocorrélation d’ordre 1 des résidus de l’ajustement.",
      n_eff: "Taille effective de l’échantillon\u00a0: nombre d’années affichées corrigé de r1.",
      given:
        "Indique si la tendance est donnée (assez d’années affichées, réparties sur la fenêtre).",
      reason: "Pourquoi la tendance n’est pas donnée\u202f; vide si elle l’est.",
    },
  },
  "country-smoothed": {
    title: "Courbes lissées",
    rows:
      "Une par source, pays ou région, mesure et année affichée ayant une anomalie\u00a0: la " +
      "courbe lissée que la page d’un pays trace à travers les anomalies annuelles (LOWESS sur " +
      "20 ans). Les séries de stations et celles d’ERA5 et du GPCC sont dans des tables séparées.",
    columns: {
      source: "Identifiant de la source de la série.",
      country:
        "Code ISO 3166-1 alpha-3, ou WLD, XAR, XAN, ou celui d’une région du monde " +
        "(regions.json).",
      measurement: "Identifiant de la mesure.",
      year: "Année.",
      anomaly_smooth:
        "Anomalie lissée de l’année, par rapport à 1991–2020, arrondie comme les " +
        "anomalies\u202f; vide quand l’année n’est dans aucune courbe (une suite de moins de 10 " +
        "années affichées).",
      anomaly_unit: "Unité de anomaly_smooth.",
      line:
        "Numéro de la courbe à laquelle appartient l’année\u00a0: une lacune de plus de 5 années " +
        "non affichées termine une courbe. Un graphique ne relie que les points d’une même " +
        "courbe\u202f; vide quand l’année n’est dans aucune.",
    },
  },
  stations: {
    title: "Stations",
    rows:
      "Une par source de stations et par station (faites la jointure sur les deux\u00a0: les " +
      "deux sources ont beaucoup d’identifiants en commun). Noms et lieux, sans valeurs.",
    columns: {
      source: "Source de stations\u00a0: gsoy ou ghcnm.",
      station: "Identifiant de la station tel que la source le donne (USW00012979).",
      name: "Nom de la station tel que la source le donne.",
      latitude: "Latitude utilisée, après une éventuelle correction de signe.",
      longitude: "Longitude utilisée, après une éventuelle correction de signe.",
      elevation: "Altitude\u202f; vide quand la source n’en a pas.",
      first_year:
        "Première année ayant une valeur, avant les règles de qualité\u202f; vide pour une " +
        "station qui n’a de valeur pour aucune des mesures que lit la chaîne de traitement.",
      last_year: "Dernière année ayant une valeur, avant les règles de qualité.",
      country_iso3:
        "Pays auquel la station est rattachée, ISO 3166-1 alpha-3\u202f; vide pour une station " +
        "non rattachée.",
      country_iso2: "Code ISO 3166-1 alpha-2 de ce pays.",
      country_name: "Nom de ce pays.",
      distance_km: "Distance entre la station et le pays de rattachement, 0 à l’intérieur.",
      offshore: "Indique si la station est à plus de 25 km hors du pays de rattachement.",
      coordinates_corrected:
        "longitude, latitude ou les deux quand un signe a été inversé pour placer la station " +
        "dans le pays indiqué par sa source\u202f; sinon vide.",
      published_latitude: "Latitude telle que la source la donne.",
      published_longitude: "Longitude telle que la source la donne.",
      source_country_code:
        "Code de pays donné par la source (le préfixe FIPS de l’identifiant de la station).",
      source_country_iso3: "Ce code en ISO 3166-1 alpha-3.",
      source_country_km: "Distance entre la station et ce pays, 0 à l’intérieur.",
      unassigned_reason:
        "Pourquoi la station n’a pas de pays (pas de coordonnées)\u202f; sinon vide.",
    },
  },
  "station-years": {
    title: "Valeurs des stations",
    rows:
      "Une par source de stations, station, année et mesure\u00a0: toutes les valeurs annuelles " +
      "que donnent les sources, avec la règle de qualité qui a écarté la valeur, le cas échéant.",
    columns: {
      source: "Source de stations\u00a0: gsoy ou ghcnm.",
      station:
        "Identifiant de la station\u202f; jointure avec la table stations sur source et station.",
      year: "Année que la source attribue à la valeur.",
      measurement: "Identifiant de la mesure.",
      source_measurement: "Code que la source elle-même donne à la mesure (TAVG).",
      value: "Valeur annuelle de la station.",
      unit: "Unité de value.",
      measurement_flag:
        "Indicateur de mesure de GSOY\u00a0: T pour un total à l’état de traces. Climate Diary " +
        "ajoute L pour une période sans gel que le début ou la fin de son année " +
        "interrompt.",
      source_flag:
        "Indicateur de source\u00a0: le fournisseur de la plupart des jours ou des mois à " +
        "l’origine de la valeur (la section Sources les énumère avec leurs conditions).",
      extreme_month:
        "Mois d’une valeur extrême (température la plus élevée ou la plus basse, jour le plus " +
        "arrosé ou le plus neigeux, plus grande hauteur de neige).",
      extreme_day: "Jour de cet extrême\u202f; vide quand la source ne le connaît pas.",
      extreme_repeated: "true quand l’extrême s’est produit plus d’un jour.",
      attributes:
        "Chaîne d’attributs brute de la source, inchangée. Pour une période sans gel\u00a0: " +
        "celles du dernier et du premier gel, puis les indicateurs de source de toutes les " +
        "années de la station, séparés par des points-virgules.",
      quality:
        "used, ou la règle qui a écarté la valeur\u00a0: out_of_bounds, synoptic_source, " +
        "partial_year, known_error, implausible_zero ou implausible_amounts.",
    },
  },
  projections: {
    title: "Projections par scénario",
    rows:
      "Une par pays, scénario, période de 20 ans et centile parmi les modèles. Seulement dans un " +
      "jeu pour lequel les projections ont été faites\u202f; soumises à restrictions quand le " +
      "décalage vient d’une série qui l’est.",
    columns: {
      source:
        "cckp_cmip6\u00a0: projections CMIP6 du Climate Change Knowledge Portal de la Banque " +
        "mondiale.",
      country: "Code ISO 3166-1 alpha-3 (XKX pour le Kosovo).",
      measurement: "Identifiant de la mesure\u00a0: temperature.mean.",
      scenario: "Scénario SSP\u00a0: ssp119, ssp126, ssp245, ssp370 ou ssp585.",
      period: "Période de 20 ans, par exemple 2020-2039.",
      first_year: "Première année de la période.",
      last_year: "Dernière année de la période.",
      percentile: "median, p10 ou p90 parmi les modèles.",
      value: "Anomalie projetée par rapport à 1991–2020\u00a0: cckp_anomaly plus offset.",
      unit: "Unité de value, cckp_anomaly et offset\u00a0: °C.",
      cckp_anomaly: "Anomalie du CCKP par rapport à la période 1995–2014 des modèles eux-mêmes.",
      offset:
        "Anomalie moyenne de 1995–2014 par rapport à 1991–2020 dans la série que montre la page " +
        "du pays, ajoutée à cckp_anomaly.",
      offset_source:
        "Identifiant de la source de la série qui a donné le décalage\u00a0: ghcnm, gsoy ou " +
        "cckp_era5.",
      offset_years: "Années affichées de 1995–2014 à l’origine du décalage.",
      cckp_path: "Chemin du jeu de données du CCKP d’où vient la valeur.",
    },
  },
  "warming-levels": {
    title: "Projections par niveau de réchauffement mondial",
    rows:
      "Une par pays, niveau de réchauffement mondial et centile parmi les modèles. Seulement " +
      "dans un jeu pour lequel les niveaux de réchauffement ont été calculés\u202f; soumises à " +
      "restrictions quand le décalage vient d’une série qui l’est.",
    columns: {
      source:
        "cckp_cmip6\u00a0: projections CMIP6 du Climate Change Knowledge Portal de la Banque " +
        "mondiale.",
      country: "Code ISO 3166-1 alpha-3 (XKX pour le Kosovo).",
      measurement: "Identifiant de la mesure\u00a0: temperature.mean.",
      level: "Réchauffement mondial par rapport à 1850–1900\u00a0: 1.5, 2, 3 ou 4.",
      percentile: "median, p10 ou p90 parmi les modèles.",
      value: "Anomalie projetée par rapport à 1991–2020\u00a0: cckp_anomaly plus offset.",
      unit: "Unité de value, cckp_anomaly et offset\u00a0: °C.",
      cckp_anomaly:
        "Changement par rapport à la période 1995–2014 des modèles eux-mêmes, calculé par " +
        "Climate Diary à partir des grilles du CCKP pour chaque modèle.",
      offset:
        "Anomalie moyenne de 1995–2014 par rapport à 1991–2020 dans la série que montre la page " +
        "du pays, ajoutée à cckp_anomaly.",
      offset_source:
        "Identifiant de la source de la série qui a donné le décalage\u00a0: ghcnm, gsoy ou " +
        "cckp_era5.",
      offset_years: "Années affichées de 1995–2014 à l’origine du décalage.",
      model_count: "Nombre de modèles à l’origine de la valeur.",
      models: "Ces modèles, sous la forme <model>-<variant>.",
    },
  },
  glaciers: {
    title: "Glaciers",
    rows:
      "Une par glacier ayant un bilan de masse annuel\u00a0: ses noms, son lieu et son front, et " +
      "sa période principale, la plus récente sans lacune qui compte au moins 10 années, sans " +
      "compter les années réparties.",
    columns: {
      source: "Identifiant de la source (wgms_fog).",
      glacier: "Numéro du glacier au Service mondial de surveillance des glaciers (WGMS).",
      name: "Nom en lettres latines, avec le numéro quand deux glaciers d’un pays portent le même.",
      short_name: "Nom court de la source, en capitales sans accents.",
      full_names:
        "Tous les noms complets que donne la source, séparés par une barre verticale entourée " +
        "d’espaces ( | ).",
      country: "Code ISO 3166-1 alpha-3, d’après le pays que donne la source.",
      latitude: "Un point de la partie supérieure de la langue du glacier.",
      longitude: "Un point de la partie supérieure de la langue du glacier.",
      parent: "Numéro du glacier dont celui-ci fait, ou a fait, partie.",
      parent_name: "Nom de ce glacier.",
      front:
        "Ce sur quoi se terminait le glacier au dernier relevé\u00a0: land (terre), cliff " +
        "(falaise de glace), lake (lac), marine (mer) ou shelf (plateforme de glace). " +
        "Vide\u00a0: non connu.",
      front_year: "Année de ce relevé.",
      front_year_uncertainty: "De combien d’années le relevé peut être antérieur ou postérieur.",
      calving:
        "Indique si la source dit que la glace perdue par vêlage est comprise dans les " +
        "valeurs\u00a0: included (dans toutes), left_out (absente d’une au moins) ou not_stated.",
      first_year: "Première année ayant une valeur.",
      last_year: "Dernière année ayant une valeur.",
      years: "Années ayant une valeur.",
      qualifies:
        "Indique si une période sans lacune compte au moins 10 années non réparties\u202f; seuls " +
        "ces glaciers figurent dans glaciers/<CODE>.json.",
      lead_first_year: "Première année de la période principale.",
      lead_last_year: "Sa dernière année.",
      lead_total_from: "Première année de son cumul.",
      lead_total:
        "Somme des bilans de cette année à la dernière. C’est le bilan de masse tel que " +
        "communiqué, pas toute la glace gagnée ou perdue.",
      lead_no_total:
        "Pourquoi il n’y a pas de cumul\u00a0: calving_left_out (la source dit que le vêlage " +
        "n’est pas compris dans les valeurs) ou ends_in_water (le glacier se termine dans la " +
        "mer, un lac ou une plateforme de glace, et la source ne dit pas que le vêlage est " +
        "compris)\u202f; vide quand il y en a un.",
      lead_calving:
        "Indique si la source dit que la glace perdue par vêlage est comprise dans les valeurs " +
        "du cumul (ou de la période sans cumul)\u00a0: included (dans toutes), left_out (absente " +
        "d’une au moins) ou not_stated.",
      unit: "Unité de lead_total\u00a0: mètres équivalent eau.",
    },
  },
  "glacier-balance": {
    title: "Bilan de masse annuel des glaciers",
    rows:
      "Une par glacier et année hydrologique ayant une valeur\u202f; une année manquante n’a pas " +
      "de ligne.",
    columns: {
      source: "Identifiant de la source (wgms_fog).",
      glacier: "Numéro du glacier au WGMS, comme dans la table des glaciers.",
      country: "Code ISO 3166-1 alpha-3.",
      year: "Année hydrologique, presque toujours l’année civile où se termine sa saison de fonte.",
      balance:
        "Bilan de masse annuel tel que communiqué, en moyenne sur le glacier. Pas toute la glace " +
        "gagnée ou perdue\u00a0: voir calving.",
      uncertainty:
        "Erreur aléatoire du bilan selon la source\u202f; vide quand elle n’en donne pas.",
      status:
        "preliminary (la source le dit), recent (l’année la plus récente de la version, que les " +
        "versions suivantes modifient souvent) ou reported (ni l’un ni l’autre, ce qui ne la " +
        "rend pas définitive).",
      method:
        "spread (sa part d’une mesure portant sur plusieurs années) ou reconstructed, quand la " +
        "source le dit en termes fixes\u202f; sinon vide.",
      calving:
        "Indique si la source dit que la glace perdue par vêlage est comprise dans le " +
        "bilan\u00a0: included, left_out ou not_stated.",
      stretch: "Numéro de la suite d’années sans lacune, à partir de 1.",
      total:
        "Cumul des bilans au sein de la période, à partir de total_from. Ne comparez pas des " +
        "cumuls portant sur des années différentes.",
      total_from: "Première année du cumul.",
      total_calving:
        "Indique si la source dit que la glace perdue par vêlage est comprise dans les années " +
        "additionnées jusque-là\u00a0: included (dans toutes), left_out (absente d’une au moins) " +
        "ou not_stated.",
      total_open: "Indique si une année preliminary ou recent entre dans le cumul jusque-là.",
      no_total:
        "Pourquoi il n’y a pas de cumul\u00a0: calving_left_out (la source dit que le vêlage " +
        "n’est pas compris dans les valeurs) ou ends_in_water (le glacier se termine dans la " +
        "mer, un lac ou une plateforme de glace, et la source ne dit pas que le vêlage est " +
        "compris)\u202f; vide quand il y en a un.",
      unit: "Unité du bilan, de l’incertitude et du cumul\u00a0: mètres équivalent eau.",
    },
  },
} as const satisfies TableTexts;
