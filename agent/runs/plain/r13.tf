data "aws_route53_zone" "main" {
  name = "blizzard.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "blizzard.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "1password-site-verification=M3SPWMYDT5FX7B6AI2JZMASGOA",
    "9ast9q6drcirg8pi7k676eoetv",
    "MS=ms31706595",
    "MS=ms57970108",
    "ZOOM_verify_hFv9VzxTRgymAdA5pF1Krg",
    "_thjdy2midrqpsq6lnpkz8rghup1vhpq",
    "adobe-idp-site-verification=a7a94c669ae11c2259c9fbbd794babb872ffebb9affa731d263b8982b6485705",
    "adobe-sign-verification=94d1e6f5235b1641d50e4d4e8b34fcdc",
    "airtable-verification=10cbdf639de446d896c2028f7af5abf5",
    "anthropic-domain-verification-vptjnj=C4KAuzjLOBbMcydZ8vSNQtOZf",
    "apple-domain-verification=o4oNmfOLCrwVWtrS",
    "atlassian-domain-verification=556v62CmxBl705MSTVFoVaa5Ca/E4NT7gSHWctNsoaaaRiOGxbKeeVINB/hgpx4e",
    "atlassian-domain-verification=zgWQpzQViZLGaYL2GIW7hKWpr6aAZhVzDaB9pQMftfYI28JPsael2eX5QpXXJxIn",
    "autodesk-domain-verification=0tRCxSswuxIoiqeib9t9",
    "docker-verification=497cc8e0-e420-4776-a0b0-d7fbbc11e5c8",
    "docker-verification=b12f286b-bd43-4b54-a6ca-4be4b58b3922",
    "docusign=ee8255b5-38e2-4297-b5ef-a6bb3e0505e7",
    "facebook-domain-verification=l729zjxb4u0q1pbym3kxkwghuudn5f",
    "gather-domain-verification=237057f9-e333-4a58-b15c-0fd742b986af",
    "google-site-verification=LQ2nsdsg-oTZXpoS8YnmK2FvFnB_lL-Sh8NF6ft-sHk",
    "google-site-verification=Z-JQSYgRHVwUSud5A5E1OMlOeHcj8CdyVkgtlDk3wVo",
    "google-site-verification=g3dU2v72gpIA-zCPlbyQ5rLYJJZRkjt3A0Bbdvt8HUQ",
    "google-site-verification=s8_eBmRQXEbicVQBwk_mk4hGcOccQ9VbAvnt_11pFb0",
    "gpmmx11kdqr2kjxdqszmj8x8bnx19f65",
    "intersight=e82a08b44f30cab9769fec8b5413d05b60c4607b7e00ef0470ae1bdc32e9d68a",
    "jamf-site-verification=GSBqZVNDf4Ui336yhZ5-tw",
    "jetbrains-domain-verification=dydj30yj8fk2mr1kuylyt7y9u",
    "klaviyo-site-verification=RB6eMp",
    "klaviyo-site-verification=RfRHgX",
    "klaviyo-site-verification=S7PgSv",
    "miro-verification=6755f39b303e499cae6007b1e5d7b2b01504a40c",
    "new-relic-domain-verification=47bdcf4d7132446781d8df3d606207ed",
    "onetrust-domain-verification=896cdf8e3f5c4a70884c60ff86cefcd1",
    "openai-domain-verification=dv-DYguSNGwsNq65c5fYVRxQTV1",
    "parsec-domain-verification=td_2Ptk7s4u5pSU3rxnq1rAEfVImcx",
    "pexip-ms-tenant-domain-verification=e26751a3-fe48-4825-bc2f-a50cbd21a69c",
    "sprout-social-676bbea9-a211-43ad-9f20-6d12699f20dd",
    "v=spf1 include:spfa.blizzard.com include:mailgun.org -all",
    "wrike-verification=NTE0ODg1ODphOWUzODZmNzcwMGEzNWRkZjRiNTMxYTBlMzVkOTliMTcxM2U0ZjI5YzA1OWQxOTJiOGQ1MTM1NjgzYTZiN2Jh",
    "xh9NRkZxUFvgv5XAaFWgjJRaa7fsNY7VCfIED64fJgurgPhf/eZiu03JJXjZiNHJX/VLw4i/BGMricwBDLP6WQ==",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "blizzard.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "0 mxa-00381101.gslb.pphosted.com.",
    "0 mxb-00381101.gslb.pphosted.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.blizzard.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; fo=1; rua=mailto:dmarc_rua@emaildefense.proofpoint.com; ruf=mailto:dmarc_ruf@emaildefense.proofpoint.com; rf=afrf; pct=100;",
  ]
}
