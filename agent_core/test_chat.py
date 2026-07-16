import requests

print("Testing Daily Briefing...")
resp = requests.post("http://localhost:8001/chat", json={"query": "오늘 일일 브리핑 해줘"})
print(resp.json()["response"][:500] + "...\n")

print("Testing RAG Search...")
resp = requests.post("http://localhost:8001/chat", json={"query": "산업부에서 발표한 나노코리아 관련 동향 찾아봐줘"})
print(resp.json()["response"][:500] + "...\n")
