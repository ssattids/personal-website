import type { ComponentType } from "react"

import { ActivationFunctionsNote } from "@/notes/activation-functions"
import { AttentionNote } from "@/notes/attention"
import { AttentionVariantsNote } from "@/notes/attention-variants"
import { Bert3DNote } from "@/notes/bert-3d"
import { BertParametersNote } from "@/notes/bert-parameters"
import { ContrastiveLossNote } from "@/notes/contrastive-loss"
import { CosineDistanceNote } from "@/notes/cosine-distance"
import { CrossEntropyNote } from "@/notes/cross-entropy-loss"
import { EmbeddingsNote } from "@/notes/embeddings"
import { EuclideanDistanceNote } from "@/notes/euclidean-distance"
import { FeedForwardNetworksNote } from "@/notes/feed-forward-networks"
import { LayerNormNote } from "@/notes/layer-norm"
import { NetworkNormalizationNote } from "@/notes/network-normalization"
import { NegativeLogLikelihoodNote } from "@/notes/negative-log-likelihood"
import { SigmoidNote } from "@/notes/sigmoid"
import { SoftmaxNote } from "@/notes/softmax"
import { TripletLossNote } from "@/notes/triplet-loss"

// note bodies by post slug; each one also needs a matching entry in `posts`
export const notes: Record<string, ComponentType> = {
  "activation-functions": ActivationFunctionsNote,
  "attention": AttentionNote,
  "attention-variants": AttentionVariantsNote,
  "bert-3d": Bert3DNote,
  "bert-parameters": BertParametersNote,
  "contrastive-loss": ContrastiveLossNote,
  "cosine-distance": CosineDistanceNote,
  "cross-entropy-loss": CrossEntropyNote,
  "embeddings": EmbeddingsNote,
  "euclidean-distance": EuclideanDistanceNote,
  "feed-forward-networks": FeedForwardNetworksNote,
  "layer-norm": LayerNormNote,
  "network-normalization": NetworkNormalizationNote,
  "negative-log-likelihood": NegativeLogLikelihoodNote,
  "sigmoid": SigmoidNote,
  "softmax": SoftmaxNote,
  "triplet-loss": TripletLossNote,
}
