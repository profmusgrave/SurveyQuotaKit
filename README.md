# SurveyQuotaKit

By Paul Musgrave.

Quota targets for any country, scaled to your N, with tolerances. One page, no server and no build step.

**Use it:** https://profmusgrave.github.io/SurveyQuotaKit/

## Run it yourself

The page is hosted by GitHub Pages from the `main` branch: Settings, then Pages, "Deploy from a branch", `main`, `/ (root)`.

If you double-click `index.html` on your own computer, only sex and age load, because browsers block pages from reading local files. Run `python3 -m http.server` in this folder and open `localhost:8000` to test everything.

## Add a characteristic

No code changes. Two steps:

1. **Put a CSV in `data`**, for as many countries as you have. Values can be percentages or population counts.

   ```
   iso3,category,value,year
   KEN,Employed,68.2,2025
   KEN,Not employed,31.8,2025
   ```

   Optional columns: `year`; `note` (shown as a warning); `ages`, `source` and `url` (where a country differs from the rest); `label` (what respondents report, such as `State`).

   To offer wider levels of the same thing, add `level2` and `level2_name` (and `level3`, `level3_name`), with `grouping` for who defines them. See the US rows in `region.csv`: `Maine`, `New England`, `Census division`, `Northeast`, `Census region`.

2. **Add a line to `data/characteristics.csv`**:

   ```
   name,file,ages,suggest_pooling,about,source,url,credit
   Employment,employment.csv,ages 15 and over,no,Modeled ILO estimates.,World Bank WDI,https://data.worldbank.org/indicator/SL.EMP.TOTL.SP.ZS,World Bank (CC BY 4.0)
   ```

   `suggest_pooling` is `yes` for characteristics with many small categories, such as region.

Reload the page and the characteristic appears as a tick box with the year of its data. Countries missing from the file show "no data". Codes that are not countries, such as World Bank aggregates, are skipped. Run `node test.js` to check every file.

### From Stata

A sketch for a WDI indicator. It has not been run in Stata, so check the result.

```stata
ssc install wbopendata
wbopendata, indicator(SL.EMP.TOTL.SP.ZS) clear long latest
keep countrycode year sl_emp_totl_sp_zs
rename (countrycode sl_emp_totl_sp_zs) (iso3 value1)
drop if missing(value1)
gen value2 = 100 - value1
reshape long value, i(iso3) j(c)
gen category = cond(c == 1, "Employed", "Not employed")
order iso3 category value year
drop c
export delimited using "data/employment.csv", replace
```

## Credit line

The appendix text ends with a credit line. To change it, open `index.html` and find `const CREDIT`. The page address is added by itself on GitHub Pages.

## What is included

| Characteristic | Countries | Population | Source |
|---|---|---|---|
| Sex, age | 236 | Any age range, by single year | UN World Population Prospects 2024, 1 January 2027 |
| Urban or rural | 211 | All ages, 2025 | World Bank WDI |
| Education | 176 | Ages 25 and over, latest year since 2010 | World Bank WDI |
| City, suburb, rural | 200 | All ages, 2020 | European Commission JRC, via Our World in Data |
| Region | 5 | US ages 18 and over, others all ages | National statistical offices. India, Canada, Chile, Namibia and the US so far |

## How the numbers are made

- **Share:** the group's population divided by everyone in the reference population.
- **Target:** share times N, rounded by the Webster (Sainte-Laguë) method. Targets add up to N, and raising N never lowers one.
- **Range:** the exact target plus or minus your points of N, but no more than your chosen percent of the target itself.
- **Pooling:** the smallest categories whose combined share stays at or below your threshold. It is only a suggestion.
- **Education:** WDI publishes cumulative levels ("at least primary"). The categories are the differences between them, using the latest year in which a country has all four.

## Limits to know about

- UN figures count residents, whatever their citizenship. For a survey of citizens they can be badly wrong, for example in the Gulf states.
- Age and sex use the UN's original 2024 files. The UN revised Togo in January 2026, and that change is not included.
- Education covers ages 25 and over, not 18 and over. 16 countries have a sudden break in the series and carry a warning.
- "Urban or rural" follows each country's own definition. "City, suburb, rural" uses one definition everywhere, and in much of Asia and Africa it counts far fewer people as rural. The page warns where the two differ by more than 20 points.
- Survey software can cap a group at its highest count. It cannot enforce the lowest.

## Licenses

Code: MIT, see `LICENSE`. The data keep their own terms:

### Data

UN data: United Nations, DESA, Population Division, World Population Prospects 2024, CC BY 3.0 IGO, taken from the [wpp2024](https://github.com/PPgp/wpp2024) R package. World Bank data: World Development Indicators, CC BY 4.0, taken from the [Open Numbers mirror](https://github.com/open-numbers/ddf--open_numbers--world_development_indicators) of October 2026. City, suburb and rural shares: European Commission, Joint Research Centre, via Our World in Data, CC BY 4.0. Regional populations: the statistical offices named in `data/region.csv`.
