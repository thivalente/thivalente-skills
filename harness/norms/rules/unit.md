# Integrable unit and Git

> Loaded by the `project` and `decomposition` owners.

The smallest delivery that can integrate safely is the execution unit. A simple card keeps one branch, including after visual approval in Analysis. A decomposed card uses a branch and PR per independently integrable subtask. Implementation, integration and resource-contention dependencies are distinct. Do not split automatically by layer nor fix an arbitrary diff size.

An intermediate branch is used only with a justification that the parts cannot integrate separately. It represents an integrable unit, not coordinator convenience. Subtasks integrated on the intermediate are not presented as delivered on the base; definitive integration and its gates remain required. The queue serializes integration, preserving independent parallel implementation. Merge stays manual until guarantees against concurrent change of the validated combination are demonstrated.

An intermediate delivery does not break existing behavior, contracts or execution that depends on missing code, nor expose incomplete functionality. Feature flag only when needed. Without safe functional isolation, do not integrate. Subtask Done requires effective integration on the base and required validations; parent Done requires all deliveries and integrated acceptance. An individual PR does not automatically close the parent.
