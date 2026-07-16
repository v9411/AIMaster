import time
from assembly_parser import start_assembly_watchdog
from crawler_parser import start_crawler_watchdog

def main():
    print("Starting LLM Wiki Builder Add-On...")
    
    assembly_observer = start_assembly_watchdog()
    crawler_observer = start_crawler_watchdog()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping LLM Wiki Builder Add-On...")
        assembly_observer.stop()
        crawler_observer.stop()
        
    assembly_observer.join()
    crawler_observer.join()

if __name__ == "__main__":
    main()
