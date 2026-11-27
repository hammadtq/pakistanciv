import shapefile, sys
from shapely.geometry import shape
R='data/raw/ne/'
def rd(n):
    r=shapefile.Reader(R+n+'/'+n+'.shp'); f=[x[0] for x in r.fields[1:]]
    return r,f
r,f=rd('ne_10m_admin_1_states_provinces')
for sr in r.iterShapeRecords():
    d=dict(zip(f,sr.record))
    if d['adm0_a3'] in('PAK','KAS','PKA') or d.get('iso_a2')=='PK' or 'Kashmir' in str(d['name']) or d['name'] in('Ladakh','Gujarat'):
        g=shape(sr.shape.__geo_interface__)
        print('ADM1',d['adm0_a3'],d['iso_a2'],d['name'],d['type_en'],round(g.area,2),[round(x,1) for x in g.bounds])
r,f=rd('ne_10m_admin_0_disputed_areas')
for sr in r.iterShapeRecords():
    d=dict(zip(f,sr.record)); g=shape(sr.shape.__geo_interface__)
    b=g.bounds
    if b[0]<82 and b[2]>60 and b[1]<38 and b[3]>20:
        print('DISP',d.get('NAME'),'|',d.get('ADMIN'),'|',d.get('SOVEREIGNT'),'|',d.get('NOTE_BRK'),round(g.area,2),[round(x,1) for x in b])
for n in ['ne_10m_admin_0_countries','ne_10m_admin_0_countries_pak']:
    r,f=rd(n)
    for sr in r.iterShapeRecords():
        d=dict(zip(f,sr.record))
        if d.get('ADM0_A3') in('PAK','KAS','IND','CHN') or 'Kashmir' in str(d.get('NAME')):
            g=shape(sr.shape.__geo_interface__)
            print(n[-13:],d['ADM0_A3'],d['NAME'],round(g.area,2),[round(x,1) for x in g.bounds] if d['ADM0_A3'] in('PAK','KAS') else '')
