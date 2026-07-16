import json
from pathlib import Path

# Check motir_news record details 
wf = Path(r'd:\Work\AI_Master\crawlService\outputs\motir_news\filter\workflow_records.json')
data = json.loads(wf.read_text(encoding='utf-8'))
rec = data['records'][0]
print('extracted_files:', rec.get('extracted_files', []))
print('final_url:', rec.get('final_url', ''))
print('start_url:', rec.get('start_url', ''))

for step in rec['steps']:
    name = step["name"]
    url = step["url_after"][:120]
    print(f'step {name}: url_after={url}')

# Check google output (JSON based)
wf2 = Path(r'd:\Work\AI_Master\crawlService\outputs\google\filter\workflow_records.json')
data2 = json.loads(wf2.read_text(encoding='utf-8'))
print(f'\n=== google ===')
print(f'config_name: {data2.get("config_name")}')
recs2 = data2.get('records', [])
print(f'records: {len(recs2)}')
if recs2:
    rec2 = recs2[0]
    ext2 = rec2.get('extracts', {})
    print(f'extracts keys: {list(ext2.keys())}')
    for k, v in ext2.items():
        print(f'  {k}: {str(v)[:120]}')

# Check mcee_10598 (기후에너지부_보도자료)
wf3 = Path(r'd:\Work\AI_Master\crawlService\outputs\mcee_10598\filter\workflow_records.json')
data3 = json.loads(wf3.read_text(encoding='utf-8'))
print(f'\n=== 기후에너지부_보도자료 ===')
recs3 = data3.get('records', [])
print(f'records: {len(recs3)}')
if recs3:
    rec3 = recs3[0]
    ext3 = rec3.get('extracts', {})
    print(f'extracts: {list(ext3.keys())}')
    print(f'extracted_files: {rec3.get("extracted_files", [])}')
