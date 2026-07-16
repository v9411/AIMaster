import os
from pathlib import Path
from dotenv import load_dotenv
from langchain_community.vectorstores import Chroma
from langchain_openai import AzureOpenAIEmbeddings

load_dotenv()

CHROMA_DB_DIR = os.getenv("CHROMA_DB_DIR", "../wiki_builder/chroma_db")

print("Initializing Embeddings...")
embeddings = AzureOpenAIEmbeddings(
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    api_version=os.getenv("OPENAI_API_VERSION"),
    model="text-embedding-3-small"
)

print(f"Connecting to ChromaDB at {CHROMA_DB_DIR}...")
vector_store = Chroma(
    collection_name="sk_innovation_wiki",
    embedding_function=embeddings,
    persist_directory=CHROMA_DB_DIR
)

query = "SK이노베이션 액침냉각"
print(f"\n[Searching Query] : '{query}'\n")

results = vector_store.similarity_search_with_score(query, k=2)

if not results:
    print("No results found.")
else:
    for i, (doc, score) in enumerate(results, 1):
        print(f"{"="*50}")
        print(f"Result #{i} | Similarity Score: {score:.4f} (Lower is more similar in distance)")
        print(f"Metadata:")
        for key, value in doc.metadata.items():
            print(f"  - {key}: {value}")
        print(f"\n[Document Content Preview (First 300 chars)]:")
        print(doc.page_content[:300].replace('\n', ' '))
        print(f"{"="*50}\n")
