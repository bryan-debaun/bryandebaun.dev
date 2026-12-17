"""
Turns IMS Toucan's models into the ONNX files the site runs, in model/, and lists them in model.json.

Run it from a checkout of IMS Toucan. See README.md.
"""
import hashlib
import json
import os
import sys

import numpy as np
import onnx
import torch
import torch.nn.functional as F
from huggingface_hub import hf_hub_download
from onnx import TensorProto, helper, numpy_helper
from torch import nn

sys.path.insert(0, os.getcwd())
from Modules.ToucanTTS.InferenceToucanTTS import ToucanTTS  # noqa: E402
from Modules.Vocoder.HiFiGAN_Generator import HiFiGAN  # noqa: E402

REVISION = "e0afe0ef703d2178dd7dc74ec298693ddb10e720"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "model")
os.makedirs(OUT, exist_ok=True)


def weights(name):
    path = hf_hub_download(repo_id="Flux9665/ToucanTTS", filename=name, revision=REVISION)
    return torch.load(path, map_location="cpu", weights_only=True)


checkpoint = weights("ToucanTTS.pt")
tts = ToucanTTS(weights=checkpoint["model"], config=checkpoint["config"])
tts.store_inverse_all()
vocoder = HiFiGAN()
vocoder.load_state_dict(weights("Vocoder.pt"))
vocoder.remove_weight_norm()
speaker = F.normalize(checkpoint["default_emb"].view(1, -1))
for model in (tts, vocoder):
    model.eval().requires_grad_(False)


class Encode(nn.Module):
    """Sounds and an accent to what the rest works from."""

    def __init__(self):
        super().__init__()
        self.tts = tts
        self.speaker = nn.Parameter(speaker.clone(), requires_grad=False)

    def forward(self, text, accent):
        language = F.normalize(self.tts.encoder.language_embedding(accent))
        condition = torch.cat([language, self.speaker], 1)
        mask = torch.ones_like(text[:, :, 0]).unsqueeze(1) > 0
        encoded, _ = self.tts.encoder(text, mask, utterance_embedding=condition, lang_ids=accent)
        return encoded, condition, self.tts.pitch_latent_reduction(encoded).transpose(1, 2)


class WithPitch(nn.Module):
    def __init__(self):
        super().__init__()
        self.tts = tts

    def forward(self, encoded, pitch):
        encoded = encoded + self.tts.pitch_embed(pitch).transpose(1, 2)
        return encoded, self.tts.energy_latent_reduction(encoded).transpose(1, 2)


class WithEnergy(nn.Module):
    def __init__(self):
        super().__init__()
        self.tts = tts

    def forward(self, encoded, energy):
        encoded = encoded + self.tts.energy_embed(energy).transpose(1, 2)
        return encoded, self.tts.duration_latent_reduction(encoded).transpose(1, 2)


class Step(nn.Module):
    """One step of a flow from noise to a result. The caller does the loop."""

    def __init__(self, flow):
        super().__init__()
        self.estimator = flow.estimator

    def forward(self, x, mu, t, condition=None):
        return self.estimator(x, torch.ones_like(mu[:, :1]), mu, t, condition)


class Decode(nn.Module):
    def __init__(self):
        super().__init__()
        self.tts = tts

    def forward(self, encoded, condition):
        decoded, _ = self.tts.decoder(encoded, None, utterance_embedding=condition)
        return self.tts.output_projection(decoded).transpose(1, 2)


def half_precision(path):
    """Stores the weights at half the size. They're widened again as the model loads, so it runs as fast."""
    model = onnx.load(path)
    stored, casts = [], []
    for tensor in model.graph.initializer:
        if tensor.data_type != TensorProto.FLOAT or np.prod(tensor.dims) < 1024:
            stored.append(tensor)
            continue
        half = numpy_helper.from_array(numpy_helper.to_array(tensor).astype(np.float16), tensor.name + "_half")
        stored.append(half)
        casts.append(helper.make_node("Cast", [half.name], [tensor.name], to=TensorProto.FLOAT))
    nodes = list(model.graph.node)
    del model.graph.initializer[:], model.graph.node[:]
    model.graph.initializer.extend(stored)
    model.graph.node.extend(casts + nodes)
    onnx.checker.check_model(model)
    onnx.save(model, path)


files = {}


def export(name, module, args, inputs, outputs, free):
    """`free` names the axis of each input and output that can be any length."""
    path = os.path.join(OUT, f"{name}.onnx")
    torch.onnx.export(module.eval(), args, path, input_names=inputs, output_names=outputs, opset_version=17,
                      dynamic_axes={key: {axis: "length"} for key, axis in free.items()})
    half_precision(path)
    with open(path, "rb") as file:
        data = file.read()
    files[f"{name}.onnx"] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    print(name, round(len(data) / 1e6, 1), "MB")


with torch.no_grad():
    torch.manual_seed(0)
    text = (torch.rand(1, 20, tts.encoder.embed[0].in_features) > 0.8).float()
    accent = torch.tensor([0])
    t = torch.tensor(0.5)
    encoded, condition, mu = Encode()(text, accent)
    noise = torch.randn(1, 1, text.shape[1])
    channels = tts.flow_matching_decoder.out_channels
    frames = torch.randn(1, channels, 90)

    # The position tables are built for the longest input so far and then fixed by the export, so build long ones first.
    for flow in (tts.pitch_predictor, tts.energy_predictor, tts.duration_predictor):
        Step(flow)(torch.randn(1, 1, 1000), torch.randn(1, mu.shape[1], 1000), t, condition)
    Step(tts.flow_matching_decoder)(torch.randn(1, channels, 4000), torch.randn(1, channels, 4000), t)

    export("encode", Encode(), (text, accent), ["text", "accent"], ["encoded", "condition", "mu"],
           {"text": 1, "encoded": 1, "mu": 2})
    for name in ("pitch", "energy", "duration"):
        export(f"{name}_step", Step(getattr(tts, f"{name}_predictor")), (noise, mu, t, condition),
               ["x", "mu", "t", "condition"], ["change"], {"x": 2, "mu": 2, "change": 2})
    for name, module in (("with_pitch", WithPitch()), ("with_energy", WithEnergy())):
        export(name, module, (encoded, noise), ["encoded", "curve"], ["sum", "mu"],
               {"encoded": 1, "curve": 2, "sum": 1, "mu": 2})
    export("decode", Decode(), (torch.randn(1, 90, encoded.shape[2]), condition), ["encoded", "condition"], ["mu"],
           {"encoded": 1, "mu": 2})
    export("refine_step", Step(tts.flow_matching_decoder), (frames, frames, t), ["x", "mu", "t"], ["change"],
           {"x": 2, "mu": 2, "change": 2})
    export("vocode", vocoder, (frames,), ["frames"], ["wave"], {"frames": 2, "wave": 2})

with open(os.path.join(HERE, "model.json"), "w", newline="\n") as file:
    json.dump(files, file, indent=2)
    file.write("\n")
