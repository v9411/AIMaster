import { readJsonArray, writeJsonArrayAtomic } from "@/lib/storage/jsonFile";
import type {
  FaceEmbedding,
  Person,
  PersonAssemblyHistoryRecord,
  PersonImage,
} from "./types";

export class PersonRepository {
  constructor(private readonly filePath: string) {}

  list(): Promise<Person[]> {
    return readJsonArray<Person>(this.filePath);
  }

  async create(person: Person): Promise<Person> {
    const persons = await this.list();
    persons.push(person);
    await writeJsonArrayAtomic(this.filePath, persons);
    return person;
  }

  async findById(personId: string): Promise<Person | null> {
    const persons = await this.list();
    return persons.find((person) => person.personId === personId) ?? null;
  }

  async deleteById(personId: string): Promise<Person | null> {
    const persons = await this.list();
    const target = persons.find((person) => person.personId === personId) ?? null;

    if (!target) {
      return null;
    }

    const next = persons.filter((person) => person.personId !== personId);
    await writeJsonArrayAtomic(this.filePath, next);
    return target;
  }
}

export class PersonImageRepository {
  constructor(private readonly filePath: string) {}

  list(): Promise<PersonImage[]> {
    return readJsonArray<PersonImage>(this.filePath);
  }

  async createMany(images: PersonImage[]): Promise<PersonImage[]> {
    const current = await this.list();
    const next = [...current, ...images];
    await writeJsonArrayAtomic(this.filePath, next);
    return images;
  }

  async findByPersonId(personId: string): Promise<PersonImage[]> {
    const images = await this.list();
    return images.filter((image) => image.personId === personId);
  }

  async deleteByPersonId(personId: string): Promise<PersonImage[]> {
    const images = await this.list();
    const removed = images.filter((image) => image.personId === personId);
    const next = images.filter((image) => image.personId !== personId);
    await writeJsonArrayAtomic(this.filePath, next);
    return removed;
  }
}

export class EmbeddingRepository {
  constructor(private readonly filePath: string) {}

  list(): Promise<FaceEmbedding[]> {
    return readJsonArray<FaceEmbedding>(this.filePath);
  }

  async createMany(embeddings: FaceEmbedding[]): Promise<FaceEmbedding[]> {
    const current = await this.list();
    const next = [...current, ...embeddings];
    await writeJsonArrayAtomic(this.filePath, next);
    return embeddings;
  }

  async findByPersonId(personId: string): Promise<FaceEmbedding[]> {
    const embeddings = await this.list();
    return embeddings.filter((embedding) => embedding.personId === personId);
  }

  async deleteByPersonId(personId: string): Promise<FaceEmbedding[]> {
    const embeddings = await this.list();
    const removed = embeddings.filter((embedding) => embedding.personId === personId);
    const next = embeddings.filter((embedding) => embedding.personId !== personId);
    await writeJsonArrayAtomic(this.filePath, next);
    return removed;
  }
}

export class PersonAssemblyHistoryRepository {
  constructor(private readonly filePath: string) {}

  list(): Promise<PersonAssemblyHistoryRecord[]> {
    return readJsonArray<PersonAssemblyHistoryRecord>(this.filePath);
  }

  async upsert(record: PersonAssemblyHistoryRecord): Promise<PersonAssemblyHistoryRecord> {
    const current = await this.list();
    const next = current.filter((item) => item.personId !== record.personId);
    next.push(record);
    await writeJsonArrayAtomic(this.filePath, next);
    return record;
  }

  async findByPersonId(personId: string): Promise<PersonAssemblyHistoryRecord | null> {
    const records = await this.list();
    return records.find((record) => record.personId === personId) ?? null;
  }

  async deleteByPersonId(personId: string): Promise<PersonAssemblyHistoryRecord | null> {
    const records = await this.list();
    const removed = records.find((record) => record.personId === personId) ?? null;
    const next = records.filter((record) => record.personId !== personId);
    await writeJsonArrayAtomic(this.filePath, next);
    return removed;
  }
}
