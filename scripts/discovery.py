"""Inspect the raw HTML, HTTP headers and assets available to a link crawler."""
from html.parser import HTMLParser
import re
from struct import unpack
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree
import zlib


class Head(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = {}
        self.title = ''
        self.in_title = False
        self.feed(html.decode('utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'title':
            self.in_title = True
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.tags['canonical'] = attrs['href']
        if tag == 'meta':
            key = attrs.get('property') or attrs.get('name')
            if key:
                assert key not in self.tags, f'Duplicate metadata {key}'
                self.tags[key] = attrs.get('content', '').strip()

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def check_card(data):
    assert len(data) < 1000000 and data.startswith(b'\x89PNG\r\n\x1a\n')
    assert data[12:16] == b'IHDR' and unpack('>II', data[16:24]) == (1200, 630), 'Expected 1200 × 630'
    pos = 8
    while pos < len(data):
        end = pos + 8 + int.from_bytes(data[pos:pos + 4], 'big')
        assert end + 4 <= len(data), 'Truncated image'
        assert zlib.crc32(data[pos + 4:end]) == int.from_bytes(data[end:end + 4], 'big'), 'Corrupt image'
        pos = end + 4
    assert data[-8:-4] == b'IEND', 'Incomplete preview'


def check_discovery(public, get, pages, headers):
    card = 'assets/img/mi-preview.png'
    check_card(get(card, b'PNG'))
    assert headers[card].get_content_type() == 'image/png'
    rules = RobotFileParser()
    rules.parse(get('robots.txt', b'Sitemap:').decode().splitlines())
    assert rules.site_maps() == [public + 'sitemap.xml']
    sitemap = ElementTree.fromstring(get('sitemap.xml', b'urlset'))
    ns = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
    assert sitemap.tag == ns + 'urlset'
    indexed = [public, public + 'about.html']
    assert sorted(node.text for node in sitemap.findall(f'{ns}url/{ns}loc')) == indexed
    for path in [*pages, card]:
        for bot in ('Googlebot', 'bingbot', 'Twitterbot', 'facebookexternalhit'):
            assert rules.can_fetch(bot, public + path), f'{bot} blocked on /{path}'
        if public + path in indexed or path == card:
            directives = ','.join(headers[path].get_all('X-Robots-Tag', []))
            assert not re.search(r'\b(noindex|none|noimageindex)\b', directives, re.I), path
    for path, html in pages.items():
        assert headers[path].get_content_type() == 'text/html', path
        head = Head(html)
        tags = head.tags
        searchable = public + path in indexed
        canonical = public + path if searchable else public + 'matchup.html'
        assert tags['canonical'] == tags['og:url'] == canonical, path
        assert tags['robots'] == ('index,follow,max-image-preview:large' if searchable else 'noindex,follow'), path
        assert tags['twitter:card'] == 'summary_large_image', path
        assert tags['og:image:type'] == 'image/png'
        assert (tags['og:image:width'], tags['og:image:height']) == ('1200', '630')
        assert tags['og:image:alt'] == tags['twitter:image:alt'] != '', path
        for network in ('og:', 'twitter:'):
            assert tags[network + 'title'] == head.title != '', path
            assert tags[network + 'description'] == tags['description'] != '', path
            assert tags[network + 'image'] == public + card, path
    print('Verified five canonical and social previews, 1200 × 630 PNG, crawl rules and two sitemap URLs')
