# SurveyQuotaKit

By Paul Musgrave.

Quota targets for online surveys in any country. Choose a country and a sample size, and get targets for sex, age, region, education and more, each with the highest count to allow, plus text for your appendix.

**Use it:** https://profmusgrave.github.io/SurveyQuotaKit/

## What it covers

| Characteristic | Countries | Population | Source |
|---|---|---|---|
| Sex, age | 236 | Any age range, by single year | UN World Population Prospects 2024, projection for 1 January 2027 |
| Urban or rural | 211 | All ages, 2025 | World Bank, World Development Indicators |
| City, suburb, rural | 200 | All ages, 2020 | European Commission, Joint Research Centre, via Our World in Data |
| Education | 176 | Ages 25 and over, latest year since 2010 | World Bank, World Development Indicators |
| Region | 5 | Ages 18 and over for the US, all ages elsewhere | National statistics for Canada, Chile, India, Namibia and the US |

You can also paste in your own figures for anything else.

## How the numbers are made

- **Target:** the group's share of the population times your sample size, rounded so that the targets add up to the sample.
- **Highest:** the target plus the points you allow, but never more than your chosen percentage of the target over it.
- **Combining small groups:** the tool suggests combining the smallest groups when together they fall below a threshold you set. You decide.
- **Education:** the World Bank publishes cumulative levels, such as "at least primary". The categories here are the differences between them.

## Limits

- UN figures count residents, whatever their citizenship. For a survey of citizens they can be badly wrong, for example in the Gulf states.
- Education shares describe people aged 25 and over, not all adults. For 16 countries the series has a sudden break, and the page warns you.
- "Urban or rural" follows each country's own definition. "City, suburb, rural" uses one definition everywhere, and in much of Asia and Africa it counts far fewer people as rural. The page warns you where the two differ by more than 20 points.
- The UN revised its figures for Togo in January 2026. That revision is not included.

## Add a characteristic

This needs no code.

1. Put a CSV in `data`, covering as many countries as you have. Values can be percentages or counts.

   ```
   iso3,category,value,year
   KEN,Employed,68.2,2025
   KEN,Not employed,31.8,2025
   ```

2. Add a line for it to `data/characteristics.csv`.

   ```
   name,file,ages,suggest_pooling,about,source,url,credit
   Employment,employment.csv,ages 15 and over,no,Modeled ILO estimates.,World Bank WDI,https://data.worldbank.org/indicator/SL.EMP.TOTL.SP.ZS,World Bank (CC BY 4.0)
   ```

The CSV can also have these columns:

- `note`: a warning to show for that country.
- `ages`, `source`, `url`: for a country that differs from the rest.
- `label`: what respondents report, such as `State`.
- `level2`, `level2_name`, `level3`, `level3_name`: wider groupings of the same categories, such as census divisions and regions. `grouping` says who defines them. The US rows in `data/region.csv` are an example.

Set `suggest_pooling` to `yes` for a characteristic with many small categories.

To try it on your own computer, run `python3 -m http.server` in this folder and open `localhost:8000`. Run `node test.js` to check every data file.

## License and data

The code is under the MIT license. The data keep their own terms:

- **UN:** United Nations, DESA, Population Division, World Population Prospects 2024, CC BY 3.0 IGO, from the [wpp2024](https://github.com/PPgp/wpp2024) R package.
- **World Bank:** World Development Indicators, CC BY 4.0, from the [Open Numbers copy](https://github.com/open-numbers/ddf--open_numbers--world_development_indicators) of October 2026.
- **City, suburb, rural:** European Commission, Joint Research Centre, via Our World in Data, CC BY 4.0.
- **Region:** the statistical offices named in `data/region.csv`.
