export interface Artifact {
  title: string;
  code: string;
}

export interface ManualImage {
  document: string;
  page: number;
  caption: string;
  image: string; // base64 PNG
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  artifacts?: Artifact[];
  images?: ManualImage[];
  isStreaming?: boolean;
}
