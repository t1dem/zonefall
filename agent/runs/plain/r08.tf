data "aws_route53_zone" "main" {
  name = "gartner.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "gartner.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "00DjZ000003QsW7=1TBjZ0000000duD; 00DhN000000En2V=1TBhN00000001If; 00DhP000001LXYH=1TBhP0000000j6n",
    "ZOOM_verify_ccu8Ucbb3XjDVqaWJxKT5F",
    "anthropic-domain-verification-ednxat=IQ65KbsWwqCgfrFDGjU3Dox5R",
    "apple-domain-verification=k0GE0BCT91wGwIyD74bKOw2pu76vgckNG8XTkpxj93w",
    "atlassian-domain-verification=8jqx2ryRUppyajabhJkDQFuiurOAJuQysDFi/wyqM11w4JVloZs9oKlFWUg0RFcu",
    "canva-site-verification=NiX71ocXK6Nit9EcqeZZ_A",
    "ciscocidomainverification=57f18449faaaa96630528f3cab6ca711051e21cb8aecdd166f57444d93b57c5",
    "docker-verification=0894b02a-7530-4d69-a114-b173e16374f7",
    "docusign=176ba6ee-d141-4b4f-951f-ed65844926a4",
    "docusign=1b2f90f6-48c2-4394-8d1d-bf2ede024866",
    "docusign=fbd0b5e3-fd26-4058-a01e-f3231247d403",
    "drift-domain-verification=84b976bbb9c08c9f8507ed99d05493997c0f91557421b746b4ef017d64d036b6",
    "google-site-verification=aKIAxvYjZsxgy4fvr3ys8D_D4naYE21UpdGV3jKNbb0",
    "google-site-verification=npR9iwOMNUbkau8Pwvd4kBqqPDMyXCUu8g5iP1PW_44",
    "hWbBxLhyKc36IrHY2zusOB2kDAgSqdhLvJAxHo7pCUBuRh8ZpBeGKBbQix2ic6FerMsaTaiZY4gzCVnjOpqaNw==",
    "lucidlink-verification=8CP62E0W0ET4MRZQS36V2YH1P8",
    "onetrust-domain-verification=5b726d00265b47399bae397d6aa108eb",
    "onetrust-domain-verification=9615d0536ed947b2bde2aff220e66c8b",
    "openai-domain-verification=dv-1CqASnTt5JNxuOGMkbJziedR",
    "paloaltonetworks-site-verification=89f74fa49f2affd44039a4cfce3efa8b83e2eee7d8f52ac84ce59d7a6f41ebb4",
    "prowly-verification=0a18c790f75457f4100202545f5060298b4099a9f9ad953a6f2cd406187d096e",
    "remarkable-domain-verification=6be85c25-a1db-43ad-bebd-2bb3172a2553",
    "slido-domain-verification=ca6c3a71-8061-4091-8dac-a342e0bd8e4b",
    "uber-domain-verification=db80ddee-dc1a-47b4-b0f9-5382e61b8cc7",
    "v=spf1 include:evspf1.gartner.com include:evspf2.gartner.com include:_spf.salesforce.com include:spf.mandrillapp.com ip4:8.15.203.113 ip4:8.15.203.114 ip4:8.15.203.115 ip4:8.15.203.116 ip4:148.59.100.16/28 ip4:216.221.170.72/29 ip4:216.221.170.250/31 ip4:\"\"216.221.171.8/29 -all",
    "webexdomainverification.FZF7=b569771f-24c7-4cd9-b087-75b779846dde",
    "x98FvuwX6an-AAO7F0eMahTQny_-",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "gartner.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "5 mx0a-0016aa01.pphosted.com.",
    "5 mx0b-0016aa01.pphosted.com.",
    "10 mxa-0016aa01.gslb.pphosted.com.",
    "10 mxb-0016aa01.gslb.pphosted.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.gartner.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=reject; fo=1; rua=mailto:dmarc_rua@emaildefense.proofpoint.com; ruf=mailto:dmarc_ruf@emaildefense.proofpoint.com;",
  ]
}
