"""Exercise indexed, unindexed, dated and unsupported cases using synthetic text only."""
import hashlib, json, os, tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from persona_ingest import build
from server import app

cases = {
    'buffett': ('Explain intrinsic value', 'Intrinsic value depends on the discounted cash a business can distribute over its life.'),
    'munger': ('Explain mental models', 'Mental models from several disciplines can reduce errors when interpreting business evidence.'),
    'graham': ('Explain margin of safety', 'A margin of safety leaves room for mistaken estimates of the worth of a security.'),
    'soros': ('Explain reflexivity', 'Reflexivity describes a feedback loop between participants’ perceptions and the market conditions they affect.'),
    'wyckoff': ('What is the Composite Man?', 'The Composite Man is a lens for reading market action as if a coordinated operator were shaping it.'),
    'livermore': ('What does sitting tight mean?', 'Sitting tight means exercising patience and not abandoning a position merely because of routine fluctuations.'),
}
with tempfile.TemporaryDirectory(prefix='lynch-qa-') as d:
    root=Path(d)
    sources=root/'src'; sources.mkdir()
    index=root/'idx'
    os.environ['PERSONA_INDEX_ROOT']=str(index)
    os.environ['PERSONA_GENERATOR']='extractive'
    os.environ.pop('PERSONA_ALLOW_REMOTE',None)
    client=TestClient(app)
    assert client.get('/api/health').status_code==200
    initially=client.get('/api/personas').json()['personas']
    assert len(initially)==7 and not any(p['available'] for p in initially if p['id'] in cases)
    for pid,(q,body) in cases.items():
        filename=f'{pid}.txt'
        p=sources/filename
        p.write_text(body+'\n\nThis privately generated test fixture is not a historical source.\n',encoding='utf-8')
        manifest={'sources':[{'persona':pid,'path':filename,'label':f'Synthetic fixture: {pid}',
                     'source_url':f'https://example.invalid/{pid}', 'rights':'original-owned','source_author':'QA synthetic', 'attribution':'interpretive',
                     'rights_reference':'Written for this automated test; no real corpus.',
                     'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}]}
        result=build(manifest,sources,index,pid,os.getenv('PERSONA_MODEL_CACHE'))
        assert result==build(manifest,sources,index,pid,os.getenv('PERSONA_MODEL_CACHE'))
        rsp=client.post('/api/chat',json={'persona':pid,'question':q})
        assert rsp.status_code==200,(pid,rsp.status_code,rsp.text)
        answer=rsp.json()
        assert answer['persona']==pid and answer['generator']=='extractive' and answer['sources'],(pid,answer)
        assert answer['sources'][0]['source_url']==f'https://example.invalid/{pid}'
        assert answer['sources'][0]['persona']==pid
        refusal=client.post('/api/chat',json={'persona':pid,'question':'How are black hole singularities detected with a gravitational interferometer?'}).json()
        assert refusal['generator']=='abstained' and not refusal['sources'],(pid,refusal)
        print(f'{pid}: offline FAISS+BM25 answer, source, abstention, idempotent rebuild OK')
    ready=client.get('/api/personas').json()['personas']
    assert sum(p['available'] for p in ready if p['id'] in cases)==6
    assert client.post('/api/chat',json={'persona':'unrecognized','question':'test'}).status_code in (404,422)
    print('API: health, 7-entry registry, availability, unknown ID rejection OK')
