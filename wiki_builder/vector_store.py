import os
from dotenv import load_dotenv
from langchain_community.vectorstores import Chroma
from langchain_openai import AzureOpenAIEmbeddings

load_dotenv()

class VectorStoreManager:
    def __init__(self):
        self.persist_directory = os.getenv("CHROMA_DB_DIR", "./chroma_db")
        os.makedirs(self.persist_directory, exist_ok=True)
        
        self.embeddings = AzureOpenAIEmbeddings(
            azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
            api_key=os.getenv("AZURE_OPENAI_API_KEY"),
            api_version=os.getenv("OPENAI_API_VERSION"),
            model="text-embedding-3-small"
        )
        
        # Initialize Chroma vector store
        self.vector_store = Chroma(
            collection_name="sk_innovation_wiki",
            embedding_function=self.embeddings,
            persist_directory=self.persist_directory
        )
        
    def add_documents(self, docs):
        """
        docs: List of langchain Document objects
        """
        if not docs:
            return
        
        # Extract unique IDs from documents metadata (assuming we set 'doc_id')
        ids = [doc.metadata.get("doc_id") for doc in docs]
        
        self.vector_store.add_documents(documents=docs, ids=ids)
        print(f"[{len(docs)}] Documents added to ChromaDB.")

    def delete_documents(self, ids):
        """
        ids: List of document IDs to delete
        """
        if not ids:
            return
        
        try:
            self.vector_store.delete(ids=ids)
            print(f"[{len(ids)}] Documents deleted from ChromaDB.")
        except Exception as e:
            print(f"Error deleting documents from ChromaDB: {e}")

# Singleton instance
vector_manager = VectorStoreManager()
