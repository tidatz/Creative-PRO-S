"""Offline integrity/identity check for the unchanged signed production APK.
Not a replacement for installation or WebView/device testing.
"""
import base64, hashlib, pathlib, struct, subprocess, tempfile, zipfile, zlib
p=pathlib.Path(__file__).parent/'public/download/DigitalElites.apk'
expected='01a6912f050e9f7ee9f2c2d67b50d754bbc635f5608774360c0ee7344f06b75f'
raw=p.read_bytes()
assert hashlib.sha256(raw).hexdigest()==expected, 'APK differs from published release'
digest=lambda value:base64.b64encode(hashlib.sha256(value).digest()).decode()
with zipfile.ZipFile(p) as z:
    assert z.testzip() is None
    mf=z.read('META-INF/MANIFEST.MF')
    sf=z.read('META-INF/DIGITAL.SF')
    assert 'SHA-256-Digest-Manifest: '+digest(mf) in sf.decode()
    manifest_sections=mf.decode().split('\r\n\r\n')
    files=set()
    for section in manifest_sections[1:]:
        if not section:continue
        fields=dict(line.split(': ',1) for line in section.splitlines())
        name=fields['Name'];files.add(name)
        assert digest(z.read(name))==fields['SHA-256-Digest'], name
    assert files=={n for n in z.namelist() if not n.startswith('META-INF/')}
    with tempfile.TemporaryDirectory(dir=pathlib.Path(__file__).parent) as td:
        t=pathlib.Path(td);(t/'signature.der').write_bytes(z.read('META-INF/DIGITAL.RSA'));(t/'signed.sf').write_bytes(sf)
        subprocess.run(['openssl','cms','-verify','-binary','-inform','DER','-in',str(t/'signature.der'),'-content',str(t/'signed.sf'),'-noverify','-out',str(t/'verified.sf')],check=True,capture_output=True)
        assert (t/'verified.sf').read_bytes()==sf
    dex=z.read('classes.dex')
    assert dex[:4]==b'dex\n'
    assert hashlib.sha1(dex[32:]).digest()==dex[12:32]
    assert zlib.adler32(dex[12:])==struct.unpack_from('<I',dex,8)[0]
    assert b'https://digital-elites.vercel.app/' in dex
    # Android signing block structure and v2/v3 IDs. The exact SHA256 above pins original bytes.
    central=struct.unpack_from('<I',raw,raw.rfind(b'PK\x05\x06')+16)[0]
    assert raw[central-16:central]==b'APK Sig Block 42'
    size=struct.unpack_from('<Q',raw,central-24)[0]
    start=central-size-8
    assert struct.unpack_from('<Q',raw,start)[0]==size
    pos=start+8; ids=set()
    while pos<central-24:
        n=struct.unpack_from('<Q',raw,pos)[0];assert n>=4
        ids.add(struct.unpack_from('<I',raw,pos+8)[0]);pos+=8+n
    assert pos==central-24 and {0x7109871a,0xf05368c0}.issubset(ids)
    # Manifest string pool: package and permission strings must exist.
    axml=z.read('AndroidManifest.xml')
    typ,hs,total=struct.unpack_from('<HHI',axml,0);assert typ==3 and total==len(axml)
    pos=hs;strings=[]
    def length8(data,p):
        x=data[p];return (((x&127)<<8)|data[p+1],p+2) if x&128 else (x,p+1)
    while pos<len(axml):
        typ,head,n=struct.unpack_from('<HHI',axml,pos);assert n>=head and n>0
        if typ==1:
            count,styles,flags,startstr,_=struct.unpack_from('<IIIII',axml,pos+8)
            for i in range(count):
                q=pos+startstr+struct.unpack_from('<I',axml,pos+head+4*i)[0]
                if flags&256:
                    _,q=length8(axml,q);ln,q=length8(axml,q);strings.append(axml[q:q+ln].decode('utf-8'))
                else:
                    ln=struct.unpack_from('<H',axml,q)[0];q+=2
                    if ln&0x8000:ln=((ln&0x7fff)<<16)|struct.unpack_from('<H',axml,q)[0];q+=2
                    strings.append(axml[q:q+ln*2].decode('utf-16-le'))
        pos+=n
    assert 'android.permission.INTERNET' in strings
    print('APK manifest package candidates:',[s for s in strings if s.startswith('tz.') or s.startswith('com.digital')])
print('PASS APK SHA256, ZIP CRC, signed manifest, CMS signature, DEX checksum, WebView origin and v2/v3 signature block structure')

