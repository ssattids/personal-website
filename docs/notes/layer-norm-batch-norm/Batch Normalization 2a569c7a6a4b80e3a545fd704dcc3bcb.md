# Batch Normalization

# Paper Name

Batch Normalization: Accelerating Deep Network Training by Reducing Internal Covariate Shift

# Background

- Training Neural networks can be finicky due to distribution of each layer’s input changing drastically during training.
- The solution to this batch normalization - which is normalizing input for each training mini-batch
- This allows:
    - use much higher learning rates
    - be less careful about initialization
- Batch normalization achieved the same accuracy with fewer training steps - and with more training steps it beats the state of the art and exceeds human performance

# Introduction

- Stochastic Gradient Descent and mini batches
    - SGD optimizes the parameters $\Theta$ of the network, so as to minimize the loss $\ell$
        - $\Theta = \arg\min_{\Theta} \dfrac{1}{N} \displaystyle\sum_{i=1}^{N} \ell(x_i, \Theta)$
            - The loss function $\ell$, for each training sample is based on $(x_i, \Theta)$ minimize the sum of all losses, while changing the argument $\Theta$
            - Parameters:
                - $x_i$ = training sample $i$
                - $N$ = total training samples
                - $\ell$ = the loss function
                - $\Theta$ = all model parameters
    - With SGD, the training proceeds, and at each step we consider a mini batch $x_{1,2,3...m-1,m}$ of size m
    - The mini batch is used to approximate the gradient of the loss function by computing gradients
        - $\dfrac{1}{m} \dfrac{\partial \ell(x_i, \Theta)}{\partial \Theta}$
            - Calculate the gradient of the loss with respect to theta
        - This is an estimate of the gradient over the training set, the quality of the estimate increases as the batch size increases
        - computation over a batch can be much more efficient than individual computations due to parallelism afforded by modern computing architectures

# Speeding up training

- The training is complicated by the fact that the inputs to each layer are affected by the parameters of all preceding layers
- the small changes to the network parameters amplify as the network gets deeper
- The key insight
    - when the layers have to constantly adapt to new input distributions (input data that does not match the training distribution) it is said to experience *covariate shift -* the key insight is that this also happens inside the neural network between the layers - and this phenomenon is call *internal covariate shift*
- Intuition Example:
    - Imagine you're layer 5 in a deep network:
    - You're trying to learn a useful transformation of your inputs
    - But your inputs (outputs from layer 4) keep changing distribution as layer 4's weights update
    - It's like trying to hit a moving target
    - This slows down training because you can't settle into a stable pattern
- Technical example:
    - Consider two transformations and networks $F_1$ and $F_2$
        - They are assembled like so: $\ell = F_2(F_1(x, \Theta_1), \Theta_2)$
            - where $x$ is a training sample
        - We can consider the first part of the network to be an output $u=F_1(x, \Theta_1)$ - then the next transformation can then be viewed as $\ell = F_2(u, \Theta_2)$
            - we can consider this $u$ to be similar to $x$, the input data
        - then the input distribution property of having the same distribution between the training and test data apply to training the sub-networks as well
        - Then $\Theta_2$ does not have to readjust to compensate for the change in the distribution of $u$ (or $F_1(x, \Theta_1)$).

# Helping with the saturation problem

- Fixed distributions of inputs to a sub-network would have benefits for the layers *outside* the sub network as well
- Consider a layer with a sigmoid function
    - More details here: [Sigmoid](https://app.notion.com/p/Sigmoid-29169c7a6a4b80578245f2aeb5de3643?pvs=21)
    - layer is $z=g(Wu+b)$ , where
        - $u$ = the layer’s input
        - $W$ = the weight matrix
        - $b$ = the bias vector
        - $g(x)$ = the sigmoid which is $\dfrac{1}{(1+e^{-x})}$
- as $|x|$ increases, $g'(x)$ tends to 0
    - $|x|$ = the absolute value of $x$ (or  $Wu+b$) increases
    - $g'(x)$ = the derivative of $g(x)$
        - $g'(x)=g(x)(1−g(x))=\dfrac{e^{-x}}{{(1+e^{-x})}^2}$
    - Here is the derivative of sigmoid
        
        ![image.png](Batch%20Normalization/image.png)
        
        - Here we can obviously see that as the absolute value of $x$ increases $g'(x)$ tends to 0
        - More details here: [Sigmoid](https://app.notion.com/p/Sigmoid-29169c7a6a4b80578245f2aeb5de3643?pvs=21)
    - 
- This means for all dimensions of $x=Wu+b$ except those with small absolute values, the gradient flowing down to $u$ will vanish and the model will train slowly
- Since $x$ is affected by $W, b$ and the parameters of all the layers before, changes to those parameters during training will likely move many dimensions of $x$ into the saturated regime of the nonlinearity and slow down the convergence - this is called the saturation problem or vanishing gradient problem
    - In practice the saturation problem is solved by ReLU, careful initialization, and small learning rates
- If we can ensure that the distribution of the non-linearity inputs remain more stable as the network trains, then the optimizer is less likely to get stuck in the saturated regime and the training would accelerate