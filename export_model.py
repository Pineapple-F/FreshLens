import sys
from core import *
from transformers import CLIPModel,CLIPVisionModel
base=CLIPModel.from_pretrained(sys.argv[1] if len(sys.argv)>1 else 'openai/clip-vit-base-patch32')
model=CLIPVisionModel(base.config.vision_config)
model.vision_model.load_state_dict(base.vision_model.state_dict())
model.half().save_pretrained(M/'vision')
