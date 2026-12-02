from base64 import b64encode
from datetime import date, timedelta
from hashlib import sha256
from html import escape
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED

SOURCE = Path(__file__).parent
ROOT = SOURCE.parent


def json_file(name):
    return json.loads((SOURCE / f'{name}.json').read_text())


def esc(value):
    return escape(str(value), quote=True)


def external(url, label, *, new_tab=True):
    if not url.startswith(('https://', 'http://')):
        raise ValueError(f'Unsuitable URL: {url}')
    target = 'target="_blank" rel="noopener"' if new_tab else 'target="_self"'
    return f'<a href="{esc(url)}" {target}>{esc(label)}</a>'


AMAP_SOURCE = 'sayram-field-guide'
AMAP_CITIES = {'自贡': '自贡市', '成都': '成都市', '伊宁': '伊宁市', '赛里木湖': '博乐市', '霍城': '霍城县', '特克斯': '特克斯县'}
AMAP_KEYWORDS = {
    '伊犁伊宁国际机场': '伊宁机场',
    '果子沟松树头观桥区': '果子沟松树头',
    '惠远古城·伊犁将军府': '伊犁将军府',
    '伊犁老城·喀赞其': '伊犁老城喀赞其',
}


def amap_url(path, **params):
    return 'https://uri.amap.com/' + path + '?' + urlencode({**params, 'src': AMAP_SOURCE, 'callnative': 1})


def amap_destination(place):
    name = place['title']
    area = place['area']
    keyword = place.get('nav') or AMAP_KEYWORDS.get(name, name)
    if area == '赛里木湖' and name in {'月亮湾', '点将台', '克勒涌珠', '西海草原', '天鹅乐水', '松树头'}:
        keyword = '赛里木湖' + name
    city = AMAP_CITIES[area]
    # Prefix short names only for the app protocol, which has no city parameter.
    scope = '赛里木湖' if area == '赛里木湖' else city
    qualified = keyword if scope.rstrip('市县') in keyword else scope + ' ' + keyword
    url = amap_url('search', keyword=keyword, city=city)
    target = {'query': qualified, 'url': url}
    coordinate = place.get('coordinate', {})
    evidence = coordinate.get('source', '')
    exact = coordinate.get('precision') == 'point'
    poi = re.fullmatch(r'https://www\.amap\.com/place/(B[0-9A-Z]+)', evidence)
    if poi and (exact or name == '天府机场站'):
        target['url'] = amap_url('marker', poiid=poi[1])
    elif exact and evidence.startswith('https://www.openstreetmap.org/'):
        # Only these exact points have an established WGS84 coordinate source.
        lon, lat = coordinate['lon'], coordinate['lat']
        target['position'] = [lon, lat]
        target['url'] = amap_url('marker', position=f'{lon},{lat}', name=name, coordinate='wgs84')
    return target


def money(left, right):
    return f'¥{left:,}–{right:,}'


ART = {p.stem: p for p in sorted((SOURCE / 'art').glob('*.webp')) if not p.stem.startswith('terrain')}


BLANK_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'


def picture(key, label='', css='', eager=False, size=''):
    classname = f' class="{css}"' if css else ''
    loading = '' if eager else ' loading="lazy"'
    variant = f' data-art-size="{size}"' if size else ''
    if key not in ART:
        raise ValueError(f'Missing illustration: {key}')
    return (f'<img{classname}{loading} decoding="async" src="{BLANK_PIXEL}" '
            f'data-art="{key}"{variant} style="--photo:var(--asset-{key})" alt="{esc(label)}">')


def asset_url(path, hosted):
    if not hosted:
        return 'data:image/webp;base64,' + b64encode(path.read_bytes()).decode()
    url = './assets/' + path.name
    if path.stem == 'atlas-lake':
        version = sha256(path.read_bytes()).hexdigest()[:10]
        return f'{url}?v={version}'
    return url


def hero_preload():
    portrait, landscape = (json.dumps(asset_url(ART[key], True)) for key in ('cover-phone','cover'))
    return f'''<script>
    if (!location.hash || location.hash==='#top') {{
      const cover=document.createElement('link');
      cover.rel='preload';
      cover.as='image';
      cover.fetchPriority='high';
      cover.href=matchMedia('(max-width:700px) and (orientation:portrait)').matches ? {portrait} : {landscape};
      document.head.append(cover);
    }}
    </script>'''


def enlarge(key, label):
    return (
        f'<button type="button" class="image-open lightbox-button" data-image="{esc(key)}" '
        f'data-caption="{esc(label)}" aria-label="{esc("查看插画 · " + label)}">↗</button>'
    )


days = json_file('days')
PREFERRED_START = date(2027, 6, 20)
NIGHT_STOPS = ['伊宁','赛湖东门外','赛湖东门外','伊宁','特克斯','特克斯','伊宁','自贡']
DAY_INTROS = [
    '从自贡坐高铁到天府机场，再飞伊宁。当天先安顿。',
    '在伊宁取车，经果子沟到赛湖东门，连住两晚。',
    '先停月亮湾，再到西岸草甸。风小再考虑登松树头。',
    '去四宫村看花田，留有余量就逛惠远古城。晚住伊宁。',
    '沿河谷到特克斯，傍晚逛八卦城和离街。',
    '留一整天给喀拉峻，从布拉克接驳去鲜花台和猎鹰台。',
    '回伊宁逛喀赞其，晚饭后核对第二天的接驳。',
    '伊宁还车飞天府，同场接高铁回自贡。',
]
DAY_QUICK = [
    ('自贡站集合', '到天府机场后转航站楼', '#day-1-stop-2', '伊宁 · 全季六星街店'),
    ('伊宁住处退房', '经 G30 果子沟去赛湖东门', '#day-2-stop-2', '赛湖东门外 · 赛湖星辰'),
    ('赛湖东门新游客中心', '东门核销，确认区间车回程', '#lake', '赛湖东门外 · 赛湖星辰'),
    ('赛湖东门镇退房', '四宫村花田按当天开放入口走', '#day-4-stop-2', '伊宁 · 全季六星街店'),
    ('伊宁住处退房', '驾车到特克斯，傍晚步行逛城', '#day-5-stop-2', '特克斯 · 全季八卦城店'),
    ('特克斯住处集合', '布拉克检票，乘区间车进草原', '#day-6-stop-2', '特克斯 · 全季八卦城店'),
    ('特克斯住处退房', '沿河谷回伊宁，先午饭再放箱', '#day-7-stop-2', '伊宁 · 全季六星街店'),
    ('伊宁住处退房', '天府机场站同场接高铁', '#return-form', '当晚返回自贡'),
]
locations = json_file('places')
logistics = json_file('logistics')
places = locations['places']
editorial = json_file('editorial')
maps = json_file('maps')
maps.update(json_file('neighborhoods'))
contours = json_file('map-contours')
map_labels = json_file('map-labels')
poi = json_file('poi-v3')
scenery = json_file('scenery-v3')
more_food = json_file('food-v3')
place_art = json_file('place-art-v4') if (SOURCE / 'place-art-v4.json').is_file() else {}
places += more_food['places']
foods = locations['foods'] + more_food['foods']

for place in places:
    name = place['title']
    if name in poi:
        place['coordinate'] = poi[name]
    if artwork := place_art.get(name):
        for field in ('title', 'address', 'nav'):
            if field in artwork:
                if field == 'title':
                    place['formerTitle'] = name
                place[field] = artwork[field]
        if artwork['key'] in ART:
            place['image'] = artwork['key']
            place['artCaption'] = artwork['caption']
            place['artRefs'] = artwork.get('refs', [])
    if name not in scenery:
        continue
    record = scenery[name]
    first_captions = {
        'bridge':'果子沟桥与沟谷远景','lavender':'四宫村花田全景','street':'六星街的彩色街巷',
        'door':'喀赞其院门近看','tekes':'从空中看八卦城格局','swans':'赛湖北西侧水鸟与岸线',
    }
    gallery = [(key, caption) for key, caption in editorial['galleries'].get(name, []) if key in record['existing']]
    gallery += [(key, first_captions.get(key, name + ' · 另一视角')) for key in record['existing'] if not any(key == item[0] for item in gallery)]
    gallery += [(item['key'], item.get('caption') or item['scene'].split('。')[0]) for item in record['prompt'] if item['key'] in ART]
    place.update({k:record[k] for k in ['why','feature','notice','duration','when']})
    place['gallery'] = gallery[:3]
    place['photoRefs'] = record['photos']
    if gallery:
        place['image'] = gallery[0][0]
        place['artCaption'] = gallery[0][1]
    if os.environ.get('SAYRAM_RELEASE') == '1':
        assert len(gallery) >= 2, (name, len(gallery))

if os.environ.get('SAYRAM_RELEASE') == '1':
    assert len(places) == 44 and len(scenery) == 21
    assert len(place_art) == 23 and len({a['key'] for a in place_art.values()}) == 23
    assert all(p.get('image') in ART and p.get('artCaption') for p in places), 'Every listed place needs labeled artwork'
    assert all(f.get('image') in ART for f in foods), 'Every food card needs artwork'
    assert all('atlas-'+key in ART for key in contours), 'Each map frame needs a base illustration'


def short_paragraphs(value, classname='reading-paragraph'):
    chunks = re.findall(r'[^。！？；]+[。！？；]*', value)
    groups = []
    current = ''
    for chunk in chunks:
        if len(current) + len(chunk) > 56 and current:
            groups.append(current)
            current = ''
        current += chunk
    if current:
        groups.append(current)
    return ''.join(f'<p class="{classname}">{esc(part)}</p>' for part in groups)


def keep_place_names(value):
    return re.sub(r'赛里木湖|果子沟|点将台|克勒涌珠|松树头|喀拉峻|六星街|喀赞其|特克斯',
                  lambda match: f'<span class="place-name-unit">{match[0]}</span>', esc(value))


def facts_panel(facts):
    def measure(value):
        return re.sub(r'\d+(?:[.：:–-]\d+)*', lambda match: f'<span class="day-metric">{match[0]}</span>', esc(value))

    return '<dl class="day-glance">' + ''.join(
        f'<div><dt>{esc(label)}</dt><dd>{measure(value)}</dd></div>' for value, label in facts
    ) + '</dl>'


def day_endpoints(number, stops):
    links = []
    for offset, label in ((0, '首站'), (len(stops) - 1, '末站')):
        stop = stops[offset]
        links.append(f'''<a href="#day-{number}-stop-{offset + 1}">
          <span>{label} <span>{esc(stop['time'])}</span></span><span>{esc(stop['title'])}</span></a>''')
    return '<nav class="day-endpoints" aria-label="当天首站与末站">' + ''.join(links) + '</nav>'


def sections_for_day(day, plan):
    details = []
    links = []
    for i, (offset, label) in enumerate(zip(plan['splits'], plan['labels'])):
        end = plan['splits'][i + 1] if i + 1 < len(plan['splits']) else len(day['stops'])
        group_id = f'day-{day["id"]}-group-{i + 1}'
        stops = ''.join(render_stop(day['id'], j, day['stops'][j]) for j in range(offset, end))
        details.append(f'<div class="timeline-group" id="{group_id}"><h4>{esc(label)}</h4>{stops}</div>')
        links.append(f'<a href="#{group_id}">{esc(label)}</a>')
    return ''.join(links), ''.join(details)


def scrubber(number, stops):
    first, last = stops[0], stops[-1]
    return f'''<div class="day-scrubber interactive" data-scrubber="{number}">
      <label for="time-scale-{number}">滑动浏览当天停靠</label>
      <div class="scale-track"><span class="rail-grip" aria-hidden="true"></span><input id="time-scale-{number}" type="range" min="0" max="{len(stops)-1}" step="1" value="0">
      <div class="scale-marks" data-slider-marks aria-hidden="true"></div></div>
      <div class="scale-ends"><span>{esc(first["time"])}</span><span>{esc(last["time"])}</span></div>
      <div class="scale-result"><output for="time-scale-{number}" data-slider-output><span>{esc(first["time"])}</span> {esc(first["title"])}</output>
      <button type="button" class="small-action" data-slider-open>展开这站</button></div>
    </div>'''
assert [d['id'] for d in days] == list(range(1, 9))
assert sum(s['nights'] for s in logistics['stays']) == 7


LOCATION_ALIASES = {
    '喀拉峻大草原景区': '喀拉峻布拉克门票站',
    '喀拉峻景区布拉克门票站': '喀拉峻布拉克门票站',
    '喀拉峻景区猎鹰台': '喀拉峻猎鹰台',
    '喀拉峻景区鲜花台': '喀拉峻鲜花台',
    '果子沟大桥': '果子沟松树头观桥区',
    '特克斯八卦城离街民俗风情步行街': '特克斯离街民俗风情步行街',
    '特克斯县太极坛': '特克斯太极坛',
    '赛湖星辰酒店 赛里木湖景区东门游客中心店': '赛湖星辰酒店（赛里木湖景区东门游客中心店）',
}


def find_place(value):
    def compact(name):
        return re.sub(r'[\W_]+', '', name).lower()
    key = compact(LOCATION_ALIASES.get(value, value))
    if not key:
        return None
    for index, place in enumerate(places):
        if compact(place['title']) == key or compact(place.get('formerTitle', '')) == key:
            return index
    matches = [i for i, p in enumerate(places) if key in compact(p['title']) or compact(p['title']) in key]
    return matches[0] if len(matches) == 1 else None


def place_action(name, label):
    if not name:
        return ''
    loc = find_place(name)
    if loc is None:
        return external(amap_url('search', keyword=name), label, new_tab=False)
    return external(places[loc]['amap']['url'], label, new_tab=False).replace(' href=', f' data-place="{loc}" href=', 1)


def amap_action(place, label='高德地图', css=''):
    link = external(place['amap']['url'], label, new_tab=False)
    attrs = (f' data-amap="{esc(place["shareId"])}" aria-haspopup="dialog" aria-controls="amap-dialog"'
             f' aria-label="{esc("高德地图 · " + place["title"])}"')
    if css:
        attrs += f' class="{esc(css)}"'
    return link.replace(' href=', attrs + ' href=', 1)


def amap_for_place(name, label='高德地图'):
    loc = find_place(name)
    if loc is not None:
        return amap_action(places[loc], label)
    return external(amap_url('search', keyword=name), label, new_tab=False) if name else ''


def render_stop(day, index, stop):
    location = ('<a href="#lake" data-follow="lake">查看湖岸停靠图</a>' if stop['place'] == '赛里木湖景区'
                else place_action(stop['place'], '查看地点详情'))
    destination = (amap_for_place('赛里木湖景区新游客中心', '高德地图 · 东门')
                   if stop['place'] == '赛里木湖景区' else amap_for_place(stop['place']))
    return f'''<details id="day-{day}-stop-{index + 1}">
      <summary><span class="time">{esc(stop['time'])}</span><span class="stop-title">{esc(stop['title'])}<span class="stop-tag">{esc(stop['tag'])}</span></span></summary>
      <div class="stop-body">{short_paragraphs(stop['detail'])}{f'<div class="links">{location}{destination}</div>' if location or destination else ''}</div>
    </details>'''


def render_day(d):
    number = d['id']
    day_date = PREFERRED_START + timedelta(days=number - 1)
    day_label = f'{day_date.month} 月 {day_date.day} 日 · 周{"一二三四五六日"[day_date.weekday()]}'
    plan = editorial['days'][number - 1]
    phase_links, stops = sections_for_day(d, plan)
    features = {2: '果子沟过境', 3: '湖区主游日', 4: '薰衣草花期', 6: '草原接驳日', 8: '当日回自贡'}
    theme = 'lake-day' if number == 3 else 'grass-day' if number == 6 else 'lavender-day' if number == 4 else ''
    day_spur = {
        3: '<a class="small-action" href="#lake" data-follow="lake">环湖地图</a>',
        8: '<a class="small-action" href="#return-form" data-follow="flight">返程试算</a>',
    }.get(number, '')
    special = f'<span class="feature-tag">{features[number]}</span>' if number in features else ''
    caption = d['caption']
    stay = place_action(d['stay'], d['stay']) if number < 8 else esc(d['stay'])
    start, access, access_link, night = DAY_QUICK[number - 1]
    follow = ' data-follow="lake"' if number == 3 else ' data-follow="flight"' if number == 8 else ''
    night_link = place_action(d['stay'], night) if number < 8 else f'<a href="#return">{esc(night)}</a>'
    facts = facts_panel(plan['facts'])
    endpoints = day_endpoints(number, d['stops'])
    prev = f'<a href="#day-{number - 1}">上一天 · {esc(days[number - 2]["short"])}</a>' if number > 1 else '<a href="#transport">去程与用车</a>'
    nxt = f'<a href="#day-{number + 1}">下一天 · {esc(days[number]["short"])}</a>' if number < 8 else '<a href="#return-form" data-follow="flight">返程试算</a>'
    return f'''<article class="day {theme}{' is-current' if number == 1 else ''}" id="day-{number}" data-day-scene="{d['image']}" aria-labelledby="day-title-{number}">
     <header class="day-lead">
       <p class="day-kicker">第 {number} 天 <span>·</span> {esc(d['phase'])} {special}
        <time class="day-date" datetime="{day_date.isoformat()}">{day_label}</time></p>
       <h3 id="day-title-{number}" tabindex="-1">{esc(d['title'])}</h3>
       <p class="day-summary">{keep_place_names(DAY_INTROS[number - 1])}</p>
       <div class="day-actions">
        <a class="small-action day-jump" href="#day-{number}-schedule">停靠时刻</a>
        <a class="small-action" href="#directory" data-guide-target="directory-tools" data-filter-day="{number}">当天地点</a>{day_spur}
       </div>
     </header>
     <div class="day-spread">
       <div class="day-at-a-glance">
        <div class="day-plan-head"><h4>当天要点</h4><span class="day-night-wide">夜宿 · {esc(NIGHT_STOPS[number-1])}</span></div>
        <ul class="day-quick phone-only">
         <li><span>首站</span><a href="#day-{number}-stop-1">{esc(start)} <small>{esc(d['stops'][0]['time'])}</small></a></li>
         <li><span>怎么接</span><a href="{access_link}"{follow}>{esc(access)}</a></li>
         <li><span>{'回到家' if number == 8 else '今晚住'}</span>{night_link}</li>
        </ul>
        {facts}
        <p class="day-watch">{keep_place_names(plan['note'])}</p>
        <p class="day-transit"><span>当天交通</span>{keep_place_names(d['transit'])}</p>
        {endpoints}
       </div>
       <div class="day-plan">
        <details class="reading-drawer day-schedule" id="day-{number}-schedule" open data-fold-on-load>
         <summary><span class="drawer-label">停靠与时刻</span><span class="drawer-meta">{len(d['stops'])} 项安排</span></summary>
         <div class="drawer-body">
          {scrubber(number, d['stops'])}
          <div class="timeline">
           <div class="timeline-tools"><nav aria-label="第 {number} 天分段">{phase_links}</nav><button type="button" class="small-action interactive" data-open-day="{number}" aria-expanded="false">展开全部</button></div>
           {stops}
          </div>
         </div>
        </details>
        <details class="reading-drawer">
         <summary><span class="drawer-label">交通与夜宿</span></summary>
         <div class="drawer-body"><div class="day-departure-detail phone-only">{facts}{endpoints}</div>{short_paragraphs(d['summary'])}<dl class="day-facts">
          <div><dt>交通</dt><dd>{esc(d['transit'])}</dd></div><div><dt>夜宿</dt><dd>{stay}</dd></div>
         </dl></div>
        </details>
        <details class="reading-drawer">
         <summary><span class="drawer-label">要确认的事与备选</span></summary>
         <div class="drawer-body day-decisions"><h4>出发前确认</h4>{short_paragraphs(d['decision'])}
          <h4>遇变化怎么走</h4>{short_paragraphs(d['fallback'])}</div>
        </details>
       </div>
       <figure class="day-photo">
        {picture(d['image'], caption)}
        {enlarge(d['image'], caption)}
        <figcaption><span>{esc(caption)}</span><span>旅行插画</span></figcaption>
       </figure>
     </div>
     <nav class="day-neighbors" aria-label="相邻行程">{prev}{nxt}</nav>
    </article>'''


ATLAS = [
    ('east', '东门与月亮湾', '东岸 · 30–45 分钟',
     '先在新游客中心核销、确认回东门方向，月亮湾只走开放的近岸步道。区间车站序和始发方向看当天线路牌。', '月亮湾'),
    ('swans', '点将台与北岸', '北岸 · 30–60 分钟',
     '看开阔岸线，有余力并确认开放再上高处。风大就在低处看湖。碰见野鸟保持距离，别下到围栏之外。', '点将台'),
    ('spring', '克勒涌珠与西海草原', '西岸 · 每处 40–60 分钟',
     '泉眼湿地、草甸和远山值得放慢。两处都开放、天气和回程宽裕时再连停。踩点只用现成步道。', '克勒涌珠'),
    ('sunset', '松树头与南岸', '南岸 · 30–60 分钟',
     '把松树头作为可删的上坡段。只有视野和体力都允许才登高，时间紧就提前从开放出口离开。自驾如走南门，按景区外公路绕回东门。', '松树头'),
]


PLACE_SHELVES = {
    'yining': ('伊宁', ('伊犁老城·喀赞其', '六星街', '伊犁州博物馆')),
    'lake': ('赛湖与霍城', ('月亮湾', '解忧公主薰衣草农场', '果子沟松树头观桥区')),
    'tekes': ('特克斯', ('特克斯太极坛', '喀拉峻鲜花台', '特克斯离街民俗风情步行街')),
    'transfer': ('往返接驳', ('自贡站', '成都天府国际机场', '伊犁伊宁国际机场', '天府机场站')),
}

PLACE_TRAVEL_LINKS = {
    'yining': ('street', '#day-7', '伊宁回城日', '喀赞其、六星街和最后一晚的接驳安排。'),
    'lake': ('cover', '#lake', '四段湖岸地图', '按东、北、西、南岸查入口和停靠建议。'),
    'tekes': ('grass', '#day-6-schedule', '喀拉峻接驳安排', '从布拉克入园，按当天车次安排鲜花台和猎鹰台。'),
    'transfer': ('flight', '#return-form', '机场换乘与试算', '按机票起降时间倒推还车和天府的接驳。'),
}


def render_place_shelves():
    shelves = []
    accounted_for = []
    for region in editorial['regions']:
        key = region['id']
        label, names = PLACE_SHELVES[key]
        selected = [find_place(name) for name in names]
        assert all(i is not None for i in selected), names
        # The airport belongs to the transfer shelf. The category and day
        # filters can still find it for either outbound or inbound travel.
        area_cards = [
            i for i, p in enumerate(places)
            if p['area'] in region['areas'] and (p['category'] != '车站' or key == 'transfer')
        ]
        indices = list(dict.fromkeys(selected + area_cards))
        accounted_for += indices
        previews = ''.join(picture(places[i]['image'], size='thumb') for i in selected[:2])
        cards = ''.join(render_place(places[i], i) for i in indices)
        image, href, title, note = PLACE_TRAVEL_LINKS[key]
        companion = f'''<article class="place place-companion interactive" hidden>
          <div class="place-top"><figure class="place-plate">{picture(image)}</figure>
           <div class="place-card-copy"><p class="place-meta">同路可查</p><h3>{esc(title)}</h3>
            <p class="place-glimpse">{esc(note)}</p><a class="map-door" href="{href}">查看安排</a></div></div></article>'''
        shelves.append(f'''<details class="place-stack" data-place-stack="{key}" data-scene-key="{esc(region['image'])}">
         <summary class="stack-cover">
          <span class="stack-photos" aria-hidden="true">{previews}</span>
          <span class="stack-title"><span class="stack-area">{esc(label)}</span><strong>{esc(region['caption'])}</strong></span>
          <span class="stack-cover-tools"><span class="stack-count" data-stack-count>{len(indices)} 处</span><span class="stack-toggle" aria-hidden="true"></span></span>
         </summary>
         <div class="stack-sheet">
          <div class="stack-intro"><p>{esc(region['description'])}</p><a class="quiet-link" href="#day-{region['day']}">看第 {region['day']} 天</a></div>
          <nav class="stack-pager interactive" aria-label="{esc(label)}图册翻页">
           <button type="button" data-stack-step="-1" aria-label="上一页地点"><span aria-hidden="true">‹</span></button>
           <span data-stack-page role="status"></span>
           <button type="button" data-stack-step="1" aria-label="下一页地点"><span aria-hidden="true">›</span></button>
          </nav>
          <div class="directory-grid">{cards}{companion}</div>
         </div>
        </details>''')
    assert sorted(accounted_for) == list(range(len(places))), 'Each place belongs to one shelf'
    return ''.join(shelves)


def render_route_days():
    summary = f'''<article class="trip-frame is-current" data-trip-frame="0" data-route-scene="cover">
      <div class="trip-frame-copy"><p class="fine">自贡往返 · 8 天 7 晚</p><h3>沿着河谷去看湖</h3>
      <p>自贡坐高铁到成都天府，飞抵伊宁后取车，走赛湖、霍城和特克斯。</p>
      <div class="trip-route-stops" aria-label="住宿安排"><span>伊宁 3 晚</span><span>赛湖东门 2 晚</span><span>特克斯 2 晚</span></div>
      <a class="small-action" href="#itinerary">打开八天行程</a></div>
      <figure class="spread-art">{picture('cover', '湖湾、草甸和远处天山')}</figure></article>'''
    return summary + ''.join(f'''<article class="trip-frame" data-trip-frame="{d['id']}" data-route-scene="{d['image']}">
      <div class="trip-frame-copy"><p class="fine">第 {d['id']} 天 · {esc(plan['route'])}</p><h3>{esc(d['title'])}</h3><p>{esc(plan['note'])}</p>
      <div class="route-preview-actions"><a class="small-action" href="#day-{d['id']}">读第 {d['id']} 天</a>
      {'<a class="small-action" href="#lake">打开环湖图</a>' if d['id'] == 3 else ''}</div></div>
      <figure class="spread-art">{picture(d['image'], d['caption'])}</figure></article>'''
      for d, plan in zip(days, editorial['days']))


def render_alternates():
    return ''.join(f'''<details class="alternate"><summary><span class="alternate-day">第 {a['day']} 天</span><span>{esc(a['title'])}</span></summary>
    <div class="alternate-body"><p>{esc(a['trigger'])}</p><ol>{''.join(f'<li>{esc(step)}</li>' for step in a['steps'])}</ol>
    <div class="links"><a href="#day-{a['day']}">回第 {a['day']} 天</a>{amap_for_place(a['place'], '在高德查看备选')}</div></div></details>'''
        for a in sorted(editorial['alternates'], key=lambda entry: entry['day']))


def render_atlas():
    return ''.join(f'''<article class="atlas-card{' is-current' if i == 0 else ''}" data-atlas="{i}">
      <div class="atlas-copy"><p class="fine">{esc(meta)}</p><h3>{esc(title)}</h3><p>{esc(copy)}</p><div class="links">{place_action(place, '停靠详情')}{amap_for_place(place)}</div></div>
      <figure class="spread-art">{picture(image, title + '旅行插画')}</figure></article>'''
      for i, (image, title, meta, copy, place) in enumerate(ATLAS))


def render_place(p, i):
    title = esc(p['title'])
    address = esc(p['address'])
    card_picture = picture(p['image'], p.get('artCaption', p['title']), 'place-thumb') if p.get('image') else ''
    quick = ''
    if p.get('gallery'):
        angles = len(p['gallery'])
        quick = f'<p class="sight-meta">{esc(p["duration"])} <span>·</span> {angles} 幅</p>'
    point = p.get('coordinate')
    west, south, east, north = maps['ili']['bounds']
    marker = (f'<a class="map-door interactive" href="#trip-points" data-poi-target="{i}">地图定位</a>'
              if point and west <= point['lon'] <= east and south <= point['lat'] <= north else '')
    css_class = ' sight-card' if p['category'] == '景点' else ''
    lead = (p.get('feature') or p['detail']).partition('。')[0] + '。'
    glimpse = f'<p class="place-glimpse">{esc(lead)}</p>'
    return f'''<article class="place{css_class}" data-place-card="{i}">
     <div class="place-top"><figure class="place-plate">{card_picture}</figure><div class="place-card-copy"><p class="place-meta">{esc(p['area'])} · {esc(p['category'])}</p>
     <h3><span class="place-static-name">{title}</span><button class="place-link" type="button" data-place="{i}">{title}</button></h3>
     {quick}{glimpse}<p class="place-address place-static">{address}</p><div class="links place-card-actions">{marker}{amap_action(p, css='map-door')}</div></div></div>
     <details class="reading-drawer"><summary><span class="drawer-label">停靠提示</span></summary><div class="drawer-body">{short_paragraphs(p['detail'])}</div></details>
    </article>'''


FOOD_VENUES = {
    '羊肉抓饭': '六星街',
    '新疆拌面': '霍城县清水河镇',
    '红柳烤肉': '特克斯离街餐饮区',
    '伊犁手工冰淇淋': '棘棘果王冰淇淋店',
    '冷水高白鲑': '赛湖东门餐饮区',
    '羊排揪片子': '马白开来羊排揪片子',
    '俄罗斯族传统列巴': '柳芭手工面包坊',
    '伊犁烤包子': '伊宁市新光街',
    '柴火馕': '特克斯离街餐饮区',
    '大盘鸡配皮带面': '六星街',
    '新疆酸奶': '六星街',
}


def render_food(f, position):
    name = f['title']
    img = f.get('image') if f.get('image') in ART else None
    photo = f'<figure class="food-photo">{picture(img, name + "旅行插画")}{enlarge(img, name)}</figure>' if img else ''
    day = int(f['day'])
    index = f.get('stop') or next((i for i,s in enumerate(days[day - 1]['stops'],1) if s['tag'] == '餐饮'), None)
    food_target = f'day-{day}-stop-{index}' if index else f'day-{day}'
    food_target_label = '看第 ' + str(day) + (' 天餐段' if index else ' 天行程')
    venue = f.get('place', FOOD_VENUES.get(name, ''))
    mapped = find_place(venue) if venue else None
    map_link = (f'<a href="#trip-points" class="interactive" data-poi-target="{mapped}">在地图看</a>'
                if mapped is not None and places[mapped].get('coordinate') else '')
    lead, end, remaining = f['detail'].partition('。')
    display_venue = places[mapped]['title'] if mapped is not None else venue
    return f'''<article class="food dish-spread" id="dish-{position}" data-food-index="{position}" data-food-area="{esc(f['area'])}">
     {photo}<div class="food-copy"><p class="food-kicker">{esc(f['area'])} · 第 {day} 天</p>
     <h3>{esc(name)}</h3><p class="dish-price">{esc(f['price'].removesuffix('预算').strip())}</p>
     <p class="dish-lead">{esc(lead + end)}</p>
     <details class="reading-drawer dish-details"><summary><span class="drawer-label">吃法与位置</span></summary>
      <div class="drawer-body">{short_paragraphs(remaining, 'food-detail') if remaining else ''}
       <div class="food-where"><h4>到哪里吃</h4>{short_paragraphs(f['venue'], 'food-detail')}</div>
       <div class="links">{place_action(venue, '餐饮地点详情')}{map_link}
       {external(f['source'], '餐食资料') if f.get('source') else ''}</div>
      </div>
     </details>
     <div class="dish-actions"><a class="quiet-link" href="#{food_target}">{food_target_label}</a>
      {amap_for_place(venue, display_venue) if display_venue else ''}</div>
     </div></article>'''


def render_food_picker():
    return ''.join(
        f'''<button type="button" class="dish-choice" data-food-choice="{i}" aria-controls="dish-{i}" aria-pressed="{str(i == 0).lower()}">
        {picture(f['image'],size='thumb')}<span>{esc(f['title'])}</span></button>'''
        for i, f in enumerate(foods)
    )


def render_stay(s, index):
    choices = []
    for field, label in [('primary', '首选'), ('backup', '备选')]:
        place_index = find_place(s[field])
        place = places[place_index]
        card_art = picture(place['image'], place['artCaption']) if place.get('artCaption') else picture(s['image'], s['title'] + '片区插画')
        lead = place['detail'].partition('。')[0] + '。'
        choices.append(f'''<article class="stay-pick"><figure>{card_art}</figure><div class="stay-pick-copy">
        <p class="stay-role">{label}</p><h4>{esc(place['title'])}</h4><p class="stay-pick-note">{esc(lead)}</p>
        <p class="fine place-static">{esc(place['address'])}</p>
        <div class="links">{place_action(place['title'], '看图与地点')}{amap_action(place)}{external(s[field+'Url'], '查房价')}</div>
        </div></article>''')
    area = ('yining', 'lake', 'tekes')[index]
    return f'''<article class="stay-card{' is-current' if index == 0 else ''}" id="stay-{area}" data-stay-card="{index}" data-stay-scene="{esc(s['image'])}">
     <div class="stay-overview"><div><p class="stay-days">{esc(s['days'])} · {esc(s['nights'])} 晚</p>
      <h3>{esc(s['title'])}</h3></div><p class="stay-price">{esc(s['range'])}</p></div>
     <div class="stay-picks">{"".join(choices)}</div>
     <details class="reading-drawer stay-detail"><summary><span class="drawer-label">订房时核对</span></summary>
      <div class="drawer-body">{short_paragraphs(s['detail'])}<a class="small-action" href="#day-{[1,2,5][index]}">看对应入住日</a></div></details>
     </article>'''


def render_budget(b, people):
    count = people if b['unit'] == 'person' else 1
    return money(b['min'] * count, b['max'] * count)


def render_checklist():
    sections = []
    for index, b in enumerate(logistics['booking']):
        items = ''.join(f'<li><label><input type="checkbox" data-check="{index}-{i}"><span>{esc(item)}</span></label></li>'
                        for i, item in enumerate(b['items']))
        window, task = b['title'].split(' · ', 1)
        sections.append(f'''<li class="prep-step"><details class="reading-drawer" data-check-step>
         <summary><span class="prep-step-copy"><span class="prep-window">{esc(window)}</span><strong>{esc(task)}</strong></span>
          <span class="drawer-meta"><span data-step-count class="interactive">0 / </span>{len(b['items'])} 项</span></summary>
         <div class="drawer-body"><ul>{items}</ul></div></details></li>''')
    return ''.join(sections)


def render_return():
    legs = [
        ('全季酒店（伊宁国际机场六星街景区店）', '伊宁住处', '集合退房', '出发前在群里确认集合点、航班和接驳车次。退房时清点证件和行李，按还车时间倒推离开酒店的时间。'),
        ('伊犁伊宁国际机场', '伊宁机场', '飞成都', '计划起飞前 3 小时到还车点，留出验车、接驳到航站楼和值机的时间。'),
        ('天府机场站', '成都天府', '机场换乘', '落地先取行李，再去天府机场站。预计到港后至少留 100 分钟，并核当天末班。'),
        ('自贡站', '自贡站', '当晚抵达', '到站后在约定位置集合。若铁路接不上，提前确认能放下全队行李的直送车辆。'),
    ]
    tabs, cards = [], []
    for index, (name, title, segment, fact) in enumerate(legs):
        place = places[find_place(name)]
        art = place['image']
        caption = place['artCaption']
        tabs.append(f'''<button type="button" data-return-tab="{index}" aria-controls="return-stop-{index}" aria-pressed="{str(index == 0).lower()}">
          <strong>{esc(title)}</strong><span>{esc(segment)}</span></button>''')
        cards.append(f'''<li class="return-stop" id="return-stop-{index}" data-return-scene="{art}">
          <figure class="return-figure">{picture(art, caption)}{enlarge(art, caption)}</figure>
          <div class="return-stop-copy"><p class="return-segment">{esc(segment)}</p><h3>{esc(title)}</h3><p class="return-stop-note">{esc(fact)}</p>
           <div class="links">{place_action(name, '查看地点详情')}{amap_action(place)}</div></div></li>''')
    return ''.join(tabs), ''.join(cards)


EXTRA_SOURCES = [
    ('art', 'OpenStreetMap · 地图数据与署名', 'https://www.openstreetmap.org/copyright', '道路、水体与场所坐标由 © OpenStreetMap contributors 提供，按 ODbL 使用。'),
    ('art', 'Mapzen · 高程数据', 'https://registry.opendata.aws/terrain-tiles/', '2026 年 11 月 27 日和 12 月 1 日取得地表高程，用于绘制地形明暗、等高线与赛湖俯视底图。'),
    ('art', 'NASA · 赛里木湖轨道影像', 'https://eol.jsc.nasa.gov/searchphotos/photo.pl?frame=111450&mission=ISS057&roll=E', '用作环湖地图的地貌和水面观感参照。底图湖岸与道路来自 OpenStreetMap，高程来自 Mapzen。'),
    ('transport', '中国民航局 · 充电宝乘机规则', 'https://www.caac.gov.cn/PHONE/XWZX/MHYW/202506/t20250626_227805.html', '充电宝随身，检查清晰 3C 标识和产品召回情况。'),
    ('visit', '博州融媒体 · 区间车历史站序', 'https://www.boznews.cn/sy/zhxw/202403/t20240315_19797325.html', '2024 年 60 元核价和当时环湖站序。乘车以到访当天为准。'),
    ('visit', '自治区发展改革委 · 赛湖区间车核价', 'https://xjdrc.xinjiang.gov.cn/xjfgw/c108396/202403/f896815d1f5f4f699597aae98dd58552.shtml', '2024 年区间车为 60 元/人次。参考历史票制和站序。'),
    ('roads', '新疆政府 · 赛里木湖环湖道路', 'https://www.xinjiang.gov.cn/xinjiang/xwfb/202508/d3e2ac9335404d798ca8674d54e94d9d.shtml', '环湖道路长度与夏季游览资料。'),
    ('roads', '新疆交通运输厅 · 出行信息入口', 'https://jtyst.xinjiang.gov.cn/xjjtysj/yyxt/yyxt_list.shtml', '出发前核对 G30 果子沟与 G577 特克斯路况。'),
    ('roads', '中国天气网 · 新疆旅游天气', 'https://www.weather.com.cn/xinjiang/xjly/', '伊宁、赛湖、霍城及草原分别看预警、降雨和阵风。'),
    ('visit', '霍城县政府 · 薰衣草花讯', 'https://www.xjhc.gov.cn/xjhc/xyctbgz/202606/e87de01228da40f4abd023d360aea2b4.shtml', '2026 年 6 月花讯用于择期。提前向花田核实实际花况。'),
    ('visit', '伊犁州政府 · 喀拉峻草原', 'https://www.xjyl.gov.cn/xjylz/c112878/201811/6eef86ca313544c0b42a77777476006b.shtml', '草原景观与游览参照。票务以当季产品为准。'),
    ('visit', '伊犁州文物局 · 伊犁州博物馆参观指南', 'https://www.xjyl.gov.cn/xjylz/c112886/202608/caec9ee61ddd4333a39d1c0855864e66.shtml', '如意街 44 号，历史开馆时间和服务电话。'),
    ('art', '文化和旅游部 · 伊犁非遗美食线路', 'https://zhuanti.mct.gov.cn/fymstslvxlzs/xl_detail/9706.html', '伊宁、惠远、特克斯地方餐点与实名店铺。'),
    ('art', '伊犁州政府 · 夏日赛湖实景', 'https://www.xjyl.gov.cn/xjylz/c112431/202606/69c4ece5b52843659e17247ba4625168.shtml', '封面竖幅据组图里的赛湖湖岸、天山轮廓及湖水重绘。'),
    ('art', '新华社 · 果子沟桥实景', 'https://jp.news.cn/20260518/9ac2829dceb447a4ab645f2be3ddf570/c.html', '桥隧和峡谷景观参照。'),
    ('art', '新华社 · 伊宁六星街实景', 'https://www3.xinhuanet.com/politics/20250926/9fa9aa10ef9341eab997ea0ed4432d15/c.html', '街区场景与地方文化。'),
]


def render_sources():
    topics = {
        'transport': '航班、高铁与乘机',
        'visit': '门票、花情与游览',
        'roads': '公路与天气',
        'art': '餐饮、实景与地图署名',
    }
    catalogs = {topic: [] for topic in topics}
    sources = [(s['topic'], s['title'], s['url'], s['detail']) for s in logistics['sources']] + EXTRA_SOURCES
    seen = set()
    for topic, title, url, detail in sources:
        if url in seen:
            continue
        seen.add(url)
        catalogs[topic].append(f'<li>{external(url,title)}<span class="source-detail">{esc(detail)}</span></li>')
    return ''.join(f'''<details class="reading-drawer source-group">
      <summary><span class="drawer-label">{label}</span><span class="drawer-meta">{len(catalogs[topic])} 条</span></summary>
      <div class="drawer-body"><ul class="source-list">{"".join(catalogs[topic])}</ul></div></details>''' for topic, label in topics.items())


budgets = logistics['budgets']
budget_subtotals = {
    unit: tuple(sum(b[bound] for b in budgets if b['unit'] == unit) * people for bound in ('min', 'max'))
    for unit, people in [('person', 5), ('group', 1)]
}
totals = [sum(bounds) for bounds in zip(*budget_subtotals.values())]
room_plans = {5: '5 人住两间双床房，另留一间单住。', 6: '6 人住三间双床房，每间两人。'}
for place in places:
    name = place.get('formerTitle') or place['title']
    place['shareId'] = sha256(name.encode()).hexdigest()[:12]
    place['amap'] = amap_destination(place)
assert len({place['shareId'] for place in places}) == len(places)
return_tabs, return_stops = render_return()
lake_booking = next(source['url'] for source in logistics['sources'] if source.get('key') == 'lake-booking')


def transfer_map_links(title):
    destinations = {
        '去程 · 自贡站接成都天府': ('自贡站', '天府机场站', '成都天府国际机场'),
        '返程 · 伊宁直飞，当晚回自贡': ('伊犁伊宁国际机场', '天府机场站', '自贡站'),
        '赛湖与喀拉峻 · 两种进景区方式': ('赛里木湖景区新游客中心', '喀拉峻布拉克门票站'),
    }.get(title, ())
    links = ''.join(amap_for_place(name, name) for name in destinations)
    return f'<div class="links" aria-label="高德地图">{links}</div>' if links else ''

def source_text(*files):
    return '\n'.join((SOURCE / file).read_text() for file in files if (SOURCE / file).is_file())


MAP_FRAMES = {
    key: json.dumps({'features': maps[key]['features'], 'contours': contours[key]}, separators=(',', ':'))
    for key in contours
}
MAP_FILES = {
    key: f'./assets/maps/{key}-{sha256(data.encode()).hexdigest()[:10]}.json'
    for key, data in MAP_FRAMES.items()
}
SONGTI_FONT = SOURCE / 'fonts' / 'songti.woff2'
PHOTO_SIZES = {'view': (860, 82), 'thumb': (280, 76)}


def encode_json(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')


def guide_data(hosted):
    data = {'website':'https://yusheng266186-beep.github.io/sayram-lake-roadbook/',
            'places': places, 'amapSource': AMAP_SOURCE, 'budgets': budgets, 'roomPlans': room_plans, 'mapLabels': map_labels,
            'regions': {r['id']:r['areas'] for r in editorial['regions']}}
    if hosted:
        data['maps'] = {key: {k: value for k, value in map_data.items() if k != 'features'}
                        for key, map_data in maps.items()}
        data['mapFiles'] = MAP_FILES
        data['contours'] = {}
    else:
        data.update(maps=maps, contours=contours)
    return encode_json(data)


def font_styles(hosted):
    content = SONGTI_FONT.read_bytes()
    url = (f'./assets/fonts/{SONGTI_FONT.name}?v={sha256(content).hexdigest()[:10]}' if hosted
           else 'data:font/woff2;base64,' + b64encode(content).decode())
    return (f"@font-face{{font-family:'Ili Songti';src:url({url}) format('woff2');"
            "font-weight:375 580;font-display:swap;}")


def write_hosted_assets(host):
    from PIL import Image

    assets = host / 'assets'
    assets.mkdir(parents=True, exist_ok=True)
    for size in PHOTO_SIZES:
        (assets / size).mkdir(exist_ok=True)
    variants = {}
    for key, path in ART.items():
        copyfile(path, assets / path.name)
        if key.startswith(('atlas-', 'mark')):
            continue
        with Image.open(path) as original:
            for size, (edge, quality) in PHOTO_SIZES.items():
                if max(original.size) <= edge:
                    continue
                scaled = original.copy()
                scaled.thumbnail((edge, edge), Image.Resampling.LANCZOS)
                url = f'./assets/{size}/{path.name}'
                scaled.save(host / url, 'WEBP', quality=quality, method=6)
                variants[f'{key}-{size}'] = url
    (assets / 'maps').mkdir(exist_ok=True)
    for key, data in MAP_FRAMES.items():
        (host / MAP_FILES[key]).write_text(data)
    (assets / 'fonts').mkdir(exist_ok=True)
    copyfile(SONGTI_FONT, assets / 'fonts' / SONGTI_FONT.name)
    return variants


doc = {
    'STYLE': source_text('style.css', 'edition.css', 'atlas-v3.css', 'reading-v4.css', 'map-polish.css', 'atmosphere.css', 'typography.css', 'drawers.css', 'field-guide.css', 'composition.css', 'closing-chapters.css', 'phone.css', 'interaction.css', 'controls.css', 'guide-index.css'),
    'FONTLICENSES': '\n\n'.join('\n'.join(line.rstrip() for line in path.read_text().splitlines())
                              for path in sorted((SOURCE / 'fonts').glob('*-OFL.txt'))),
    'SCRIPT': (SOURCE / 'app.js').read_text().replace('  /* EDITION */', source_text('interaction.js', 'atmosphere.js', 'maps.js', 'edition.js', 'atlas-v3.js', 'collections.js', 'clock.js', 'amap.js')),
    'TRIPFRAMES': render_route_days(),
    'ROUTETABS': '<button type="button" data-route-day="0" aria-pressed="true">全程</button>' + ''.join(f'<button type="button" data-route-day="{d["id"]}" aria-label="预览第 {d["id"]} 天 · {esc(d["short"])}" aria-pressed="false">{d["id"]:02}</button>' for d in days),
    'ALTERNATES': render_alternates(),
    'RETURNPLACES': ''.join(amap_for_place(name, name) for name in ['全季酒店（伊宁国际机场六星街景区店）','伊犁伊宁国际机场','天府机场站','自贡站']),
    'RETURNTABS': return_tabs,
    'RETURNSTOPS': return_stops,
    'OVERVIEW': ''.join(f'<li><a href="#day-{d["id"]}">{esc(d["short"])}</a><span>{esc(place)}</span></li>' for d,place in zip(days,NIGHT_STOPS)),
    'DAYNAV': ''.join(f'<a href="#day-{d["id"]}" data-day="{d["id"]}"><span class="day-num">{d["id"]:02}</span><span>{esc(d["short"])}</span></a>' for d in days),
    'DAYS': ''.join(map(render_day, days)),
    'DAYOPTIONS': ''.join(f'<button type="button" data-option="{d["id"]}" data-label="第 {d["id"]} 天"><span>第 {d["id"]} 天</span><small>{esc(d["short"])}</small></button>' for d in days),
    'ATLAS': render_atlas(),
    'MAPCREDITS': '<span class="map-credits"><span>插画底图</span>' + external(maps['credits']['data'], '© OpenStreetMap') + external(maps['credits']['terrain'], '高程数据') + '</span>',
    'PLACES': render_place_shelves(),
    'FOODS': ''.join(render_food(f, i) for i, f in enumerate(foods)),
    'FOODPICKER': render_food_picker(),
    'FOODCOUNT': str(len(foods)),
    'PAIRING': ''.join(f'<article><p>{esc(x["area"])}</p><h3>{esc(x["title"])}</h3><p>{esc(x["note"])}</p></article>' for x in more_food['pairing']),
    'STAYS': ''.join(render_stay(stay, i) for i,stay in enumerate(logistics['stays'])),
    'TRANSFERS': ''.join(f'<details class="reading-drawer"><summary><span class="drawer-label">{esc(t["title"])}</span></summary>'
                         f'<div class="drawer-body">{short_paragraphs(t["detail"])}{transfer_map_links(t["title"])}</div></details>' for t in logistics['transfers']),
    'DEFAULTTOTAL': money(*totals),
    'DEFAULTPERSON': f'{money(*(round(x / 5) for x in totals))} / 人',
    'PERSONSUBTOTAL': money(*budget_subtotals['person']),
    'GROUPSUBTOTAL': money(*budget_subtotals['group']),
    'DEFAULTROOMS': room_plans[5],
    'BUDGETCOUNT': str(len(budgets)),
    'BUDGETCHART': ''.join(f'<span data-budget-segment="{unit}" style="flex-grow:{sum(bounds)}"></span>' for unit, bounds in budget_subtotals.items()),
    'BUDGET': ''.join(f'<div><dt>{esc(b["title"])}</dt><dd data-budget-row="{i}">{render_budget(b,5)}</dd><dd class="budget-detail">{esc(b["detail"])}</dd></div>' for i,b in enumerate(budgets)),
    'CHECKLIST': render_checklist(),
    'CHECKCOUNT': str(sum(len(step['items']) for step in logistics['booking'])),
    'SOURCES': render_sources(),
    'SOURCEPHOTO': picture('sunset', '赛里木湖南岸暮色，旅行插画') + picture('flower', '喀拉峻鲜花台，旅行插画'),
    'LAKEBOOKING': external(lake_booking, '赛湖预约公告'),
    'HEROIMG': '<picture class="hero-picture">' + picture(
        'cover', '赛里木湖青蓝水面、湖岸草甸与远处天山', 'hero-img'
    ) + '</picture>',
}
doc.update({key.upper(): picture(key, '', 'mark', eager=True) for key in ART if key.startswith('mark')})
template = (SOURCE / 'page.html').read_text()
offline_name = '赛里木湖畔-伊犁八日.html'


def render_page(hosted=False, variants=None):
    art_urls = {key: asset_url(path, hosted) for key, path in ART.items()}
    art_urls.update(variants or {})
    fields = doc | {
        'ARTSTYLE': ':root{' + ''.join(f'--asset-{key}:url("{url}");' for key, url in art_urls.items()) + '}',
        'FONTS': font_styles(hosted),
        'HEROPRELOAD': hero_preload() if hosted else '',
        'DATA': guide_data(hosted),
        'OFFLINEFILE': './sayram-offline.zip' if hosted else './index.html',
        'OFFLINENAME': 'sayram-offline.zip' if hosted else offline_name,
        'OFFLINELABEL': '下载离线 HTML（ZIP）' if hosted else '下载离线 HTML',
    }
    return re.sub(r'@@([A-Z]+)@@', lambda m: fields[m[1]], template)


page = render_page()
(ROOT / 'dist').mkdir(exist_ok=True)
(ROOT / 'dist' / 'index.html').write_text(page)
(ROOT / offline_name).write_text(page)

if directory := os.environ.get('SAYRAM_SITE_DIST'):
    host = Path(directory)
    variants = write_hosted_assets(host)
    (host / 'index.html').write_text(render_page(hosted=True, variants=variants))
    bundle = host / 'sayram-offline.zip'
    with ZipFile(bundle, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
        archive.write(ROOT / offline_name, offline_name)
    assert bundle.stat().st_size < 25 * 1024 ** 2, 'Sites single-file size limit'

print(f'8 天 / 7 晚 / {sum(len(d["stops"]) for d in days)} 项停靠 / {len(places)} 个地点 / {sum(not k.startswith("terrain") for k in ART)} 幅插画与图标 / {len(page.encode()):,} 字节')
