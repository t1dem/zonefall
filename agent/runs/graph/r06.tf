data "aws_route53_zone" "main" {
  name = "uber.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "uber.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "AD5-G1R-7NJ",
    "Dynatrace-site-verification=95915cac-be11-4e1a-81b7-9580122d59d1__vrv8sf7b41uebre15lgg3c5tko",
    "MS=607A6B094E5395250B2F88D76D42FFB6DC2C18A4",
    "SFMC-4eGhjXSll4RESL8vyX0CBVbTfffzejZShsyAXBrT",
    "_26a8qlr3df4hbl6zve94e918z0g5wud",
    "apple-domain-verification=Da2R4Md5eAUVUg038WJnE-_ifFtCwYYc_Dlmx3EaPsU",
    "apple-domain-verification=NGLGgklojeSRTo9T",
    "atlassian-domain-verification=M5S2mTVz1nn58QsIgP0q4BLRplQvKva5IHHG5usoAYecrD00FTI5zR2tzAmNnI9L",
    "atlassian-domain-verification=MMotF76tU47LiNcsEf06+lzKmWly4PgbYpYZqHy3a9YdTdY4S43ay72YkkxTmzff",
    "atlassian-sending-domain-verification=0302bdf3-f835-4464-979d-7beeda0dbe97",
    "autodesk-domain-verification=wa1khlrPnOY-93pE5_nH",
    "beautifulai-site-verification=ed0fad99-1b20-4963-ab5b-538f0f915117",
    "c9s6q2+D+iTzxyax7z2ol/gbj0Rqq8Loojleaq22ZDM=",
    "ca3-ffffa27c6ab6493ba5e2ffd4f8961467",
    "crz6wwryflvvfk4kvk5lqfk78p02dc7m",
    "docker-verification=e121526a-c4bd-4829-8f6b-c4a3c93f0029",
    "docusign=635f0402-4f58-42de-8e07-e1da6d8a971a",
    "docusign=ce93a9f0-d430-4abb-aee8-ec66524c1f12",
    "dtm-domain-verification=EtPupN9aHsJIAtWeUzmu_aAa6o5BQsvO73iDfQIKkx4",
    "duo_sso_verification=EArnP8qJQk9QUv3i30tGmhVOfsuivQxEgBlNLIF8EaD3ZimeyV2Iq5rBJQHWcaUMl",
    "duo_sso_verification=efpKKW3WtEX7Ln6CBDAQyyNA5mwOU0KxFopDN2LtcawWUcGa6BByYIq5LG69lDrq",
    "f621e431-a485-4094-8587-2f76f441ccab",
    "facebook-domain-verification=fgnbsxqefhg2pzugzl4vcw82ylgagg",
    "google-site-verification=9kwu-dlf_JSf0XtaHK2xK-Cowpra8TnHbfTRCa7NBk0",
    "google-site-verification=bywbMPdGdGaSev-nAuHwbdYjZziw9oPeGkOgBD5UyK0",
    "google-site-verification=p21addAHCLTiBqVhN6P3leSJNO2ob8edJtQbICdXCj8",
    "google-site-verification=yHvJ7x6qUkjrzRfaPzSO5Iu42eP70uSS0Q88xPFBbSU",
    "heygen-verification=csw8tc94hq9l9umgtzfj7i7nfi5mu3jn",
    "hpe-greenlake-domain-verification=6553304837784b7232736d71514737737353622d6854354e343534554c71754f",
    "lovable_verification=workspace_01jz0y1v0ff9cv8hsxkbvawqhx",
    "mandrill_verify.5Qnmy5yihDZ4mJwXJ0VP7w",
    "mandrill_verify.UYz1FLL51N9Ky3RCgCUZGQ",
    "mixpanel-domain-verify=a35ee3f7-3848-4a0b-822e-d429b507c0c6",
    "notion-domain-verification=ReKaEX54F5cGF2V3IKgyilPZF3TjQ34Iua63ng0LHDC",
    "omnissa-connect-verification-da151bda-e79c-445f-9099-1fead7f31add",
    "openai-domain-verification=dv-wtb3VIyo0DtnGsiQN4DnZ4c7",
    "paloaltonetworks-site-verification=3327f3297af9c72f67c1c913632810f16877ddb0b9f24330f5a6ff76e915035d",
    "paloaltonetworks-site-verification=f567a8ba5a35da704fb1e540c1e50bbaa33bc2ea6b87193c22e1c9ae29348b2a",
    "postman-domain-verification=4c640467e16a94ba218b31f435eb42e0749d16ab4168939f9ad5eb4ec3abb91cd63ca90ef5ccd3e4a8f4049444c3a267225ffde0ea6a9c8d84bb6e904034a1cc",
    "stripe-verification=79f7b9921824c7fd1cd4ffc20fc10f662a5322317c8290f124b4e18d9ebd19e0",
    "tiktok-developers-site-verification=cCZKENHfoFc48Ks8x4K7IMa9NCyD1ggk",
    "uber-site-verification=56157b0f-0f5f-4bdc-8a64-9c313ac173a5",
    "v=spf1 include:uber.com._nspf.vali.email include:%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email include:mailgun.org ~all",
    "workplace-domain-verification=HhUs1CkDiWsL4Nlmkdb6IOVjrebKb1",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "uber.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "2 aspmx.l.google.com.",
    "5 alt1.aspmx.l.google.com.",
    "5 alt2.aspmx.l.google.com.",
    "10 alt3.aspmx.l.google.com.",
    "10 alt4.aspmx.l.google.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.uber.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; rua=mailto:dmarc_agg@vali.email",
  ]
}
