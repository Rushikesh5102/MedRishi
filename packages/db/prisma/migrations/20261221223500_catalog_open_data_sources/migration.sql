-- Additive enum expansion for free public & open-source medicine data APIs
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'OPENFDA';
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'RXNORM';
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'DAILYMED';
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'PUBCHEM';
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'JAN_AUSHADHI';
ALTER TYPE catalog."CatalogSourceName" ADD VALUE IF NOT EXISTS 'OPENSOURCE_DATASET';
