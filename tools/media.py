"""Run from repository root. Reports and maps belong outside the public repo."""
import sys, argparse, csv, hashlib, json, os, re, subprocess
from collections import Counter, defaultdict
from pathlib import Path
from validation import provider_map, validate

def connect():
    import boto3
    path = Path.home()/'.cib_api_keys.json'
    k = (json.loads(path.read_text()) if path.exists() else {}) | dict(os.environ)
    return boto3.client('s3', endpoint_url=f"https://{k['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
        aws_access_key_id=k['R2_UPLOAD_KEY_ID'], aws_secret_access_key=k['R2_UPLOAD_SECRET'], region_name='auto')

def inventory(client, bucket):
    return {o['Key']:(o['Size'], o['ETag'].strip('"'))
            for page in client.get_paginator('list_objects_v2').paginate(Bucket=bucket)
            for o in page.get('Contents',[])}

def check_limit(current, delta, ceiling):
    if current + delta > ceiling:
        raise SystemExit("Projected ceiling exceeded, upload stopped")

def fingerprint(path):
    return path.stat().st_size, hashlib.md5(path.read_bytes()).hexdigest()

def run():
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('mapping',type=Path)
    p.add_argument('pilot',type=Path)
    p.add_argument('--snapshot',type=Path)
    p.add_argument('--bucket',default='cib-clips')
    p.add_argument('--ceiling',type=int,default=8_000_000_000)
    p.add_argument('--upload',type=Path,help='Previously reviewed dry-run report')
    p.add_argument('--manifest',type=Path,required=True)
    a=p.parse_args()
    if a.snapshot and a.upload:
        p.error('Uploads require live inventory')
    if a.snapshot:
        remote={k:tuple(v) for k,v in json.loads(a.snapshot.read_text()).items()}
    else:
        client=connect()
        remote=inventory(client,a.bucket)
    ids={c['id']:c['dur'] for c in json.loads(Path('data/clips.json').read_text())['clips']}
    mapping=provider_map(a.mapping.read_text())
    providers={'orig':'English'}
    sources={'orig':a.root/'04_clips'}
    protected=set()
    for code,(provider,folder) in mapping.items():
        providers[code]=provider
        if folder:
            sources[code]=a.root/'07_dubbed'/folder
    def local(folder,id):
        return folder/f"{id}_{'orig' if folder.name=='04_clips' else folder.name}.mp4"
    expected=set()
    jobs={}
    conflicts=[]
    rejected={}
    for code in providers:
        for id in ids:
            key=f'{code}/{id}_{code}.mp4'
            expected.add(key)
            if code not in sources: continue
            path=local(sources[code],id)
            if not path.is_file(): continue
            sig=fingerprint(path)
            protected.add(sig)
            if key in remote:
                if sig!=remote[key]: conflicts.append(key)
            else:
                original=local(sources['orig'],id)
                try:
                    ref=remote.get(f'orig/{id}_orig.mp4')
                    if ref and fingerprint(original)!=ref:
                        raise ValueError('Local reference differs from R2')
                    validate(path,original,ids[id])
                    jobs[key]=(path,sig)
                except (ValueError,KeyError,OSError,subprocess.CalledProcessError) as exc:
                    rejected[key]=str(exc)
    sizes=Counter()
    usage=Counter()
    copies=defaultdict(list)
    for k,sig in remote.items():
        prefix=k.split('/')[0]
        sizes[prefix]+=sig[0]
        usage[providers.get(prefix,'pilot' if prefix.startswith('p-') else 'other')]+=sig[0]
        if sig[0]: copies[sig].append(k)
        if k in expected: protected.add(sig)
    candidates=[]
    held=[]
    for row in csv.DictReader(a.pilot.open(encoding='utf-8-sig')):
        code=row['code'] or ''
        if not re.fullmatch('p-(cn|hk|it)-[1-4]',code): continue
        folder=a.root/'07_dubbed'/row['source']
        for id in ids:
            k=f'{code}/{id}_{code}.mp4'
            if k not in remote: continue
            path=local(folder,id)
            if (not row['source'].startswith('stage0/') or folder in sources.values()
                or remote[k] in protected or not path.is_file() or not remote[k][0]
                or fingerprint(path)!=remote[k]):
                held.append(k)
            else:
                candidates.append(dict(key=k,backup=str(path.resolve()),bytes=remote[k][0],etag=remote[k][1]))
    a.manifest.write_text(json.dumps(dict(bucket=a.bucket,dry_run=True,candidates=candidates,held=held),indent=2))
    total=sum(sizes.values())
    extra=sum(sig[0] for path,sig in jobs.values())
    missing=sorted(expected-remote.keys())
    signatures={k:list(sig) for k,(_,sig) in jobs.items()}
    print(json.dumps(dict(rejected=rejected,signatures=signatures,bytes=total,prefix=sizes,provider=usage,missing=missing,
        duplicates=[v for v in copies.values() if len(v)>1],conflicts=conflicts,
        outside_final=sorted(remote.keys()-expected),upload=list(jobs),extra=extra,
        projected=total+extra,ceiling=a.ceiling,cleanup_count=len(candidates)),indent=2))
    check_limit(total,extra,a.ceiling)
    if not a.upload: return
    if rejected: sys.exit("Resolve rejected media before upload")
    approved=json.loads(a.upload.read_text())['signatures']
    if any(approved.get(k)!=sig for k,sig in signatures.items()):
        sys.exit("New or changed files, review a fresh plan")
    for k,(path,sig) in jobs.items():
        data=path.read_bytes()
        if (len(data),hashlib.md5(data).hexdigest())!=sig: sys.exit('Changed '+k)
        client.put_object(Bucket=a.bucket,Key=k,Body=data,ContentType='video/mp4',IfNoneMatch='*')

if __name__=='__main__':
    run()
